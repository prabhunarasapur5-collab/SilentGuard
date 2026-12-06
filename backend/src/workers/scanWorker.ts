import type { EnvConfig } from '../config/env';
import type { CheckRepository } from '../db/repositories/checkRepository';
import type { ScanRepository } from '../db/repositories/scanRepository';
import { evaluateDetectionRules } from '../detection/rules';
import type { DiagnosticService } from '../diagnostics/diagnosticService';
import { AppError } from '../middleware/errorHandler';
import {
  runPlaywrightScan,
  ScannerInfrastructureError,
  type PlaywrightScanInput,
  type PlaywrightScanResult,
} from '../scanner/playwrightRunner';
import {
  defaultDnsLookup,
  validatePublicUrl,
  type DnsLookupFn,
} from '../services/urlSecurity';
import type { ProgressStage } from '../types/api';

export type ScanExecutorFn = (
  input: PlaywrightScanInput,
) => Promise<PlaywrightScanResult>;

export interface ScanWorkerDeps {
  env: EnvConfig;
  scanRepo: ScanRepository;
  checkRepo: CheckRepository;
  diagnosticService?: DiagnosticService;
  dnsLookup?: DnsLookupFn;
  allowLoopbackForTest?: boolean;
  scanExecutor?: ScanExecutorFn;
}

export class ScanWorker {
  private readonly queue: string[] = [];
  private isProcessing = false;
  private isShuttingDown = false;
  private activePromise: Promise<void> | null = null;
  private idleResolvers: Array<() => void> = [];
  private readonly dnsLookup: DnsLookupFn;
  private readonly allowLoopbackForTest: boolean;
  private readonly scanExecutor: ScanExecutorFn;

  constructor(private readonly deps: ScanWorkerDeps) {
    this.dnsLookup = deps.dnsLookup ?? defaultDnsLookup;
    this.allowLoopbackForTest = deps.allowLoopbackForTest ?? false;
    this.scanExecutor = deps.scanExecutor ?? runPlaywrightScan;
  }

  enqueue(scanId: string): void {
    if (this.isShuttingDown) {
      return;
    }

    this.queue.push(scanId);
    if (!this.isProcessing) {
      setImmediate(() => {
        void this.drainQueue();
      });
    }
  }

  async waitForIdle(): Promise<void> {
    if (!this.isProcessing && this.queue.length === 0 && !this.activePromise) {
      return;
    }
    return new Promise((resolve) => {
      this.idleResolvers.push(resolve);
    });
  }

  async shutdown(): Promise<void> {
    this.isShuttingDown = true;
    this.queue.length = 0;
    if (this.activePromise) {
      await this.activePromise.catch(() => undefined);
    }
    try {
      this.deps.scanRepo.cancelActiveScans(
        'Scan cancelled because the server shut down.',
      );
    } catch {
      // Database may already be closed during test teardown.
    }
  }

  private notifyIdleIfDone(): void {
    if (!this.isProcessing && this.queue.length === 0) {
      const resolvers = this.idleResolvers.splice(0, this.idleResolvers.length);
      for (const resolve of resolvers) {
        resolve();
      }
    }
  }

  private async drainQueue(): Promise<void> {
    if (this.isProcessing || this.isShuttingDown) {
      return;
    }

    this.isProcessing = true;

    try {
      while (this.queue.length > 0 && !this.isShuttingDown) {
        const scanId = this.queue.shift()!;
        this.activePromise = this.processScan(scanId);
        await this.activePromise;
        this.activePromise = null;
      }
    } finally {
      this.isProcessing = false;
      this.activePromise = null;
      this.notifyIdleIfDone();
    }
  }

  private async processScan(scanId: string): Promise<void> {
    const scan = this.deps.scanRepo.findById(scanId);
    const options = this.deps.scanRepo.findOptionsById(scanId);
    if (!scan || !options || scan.status !== 'queued') {
      return;
    }

    const safeUpdateProgress = (
      stage: ProgressStage,
      percent: number,
      message: string,
      markRunning = false,
    ) => {
      if (this.isShuttingDown) {
        return;
      }
      try {
        this.deps.scanRepo.updateProgress(
          scanId,
          stage,
          percent,
          message,
          markRunning,
        );
      } catch {
        // Ignore progress write failures if DB closed during shutdown.
      }
    };

    try {
      safeUpdateProgress(
        'launching_browser',
        10,
        'Validating target and launching browser',
        true,
      );

      // Re-validate SSRF right before running the scan to defend against DNS changes.
      await validatePublicUrl(scan.targetUrl, this.dnsLookup, 'url', {
        allowLoopbackForTest: this.allowLoopbackForTest,
      });

      const checks = this.deps.checkRepo.listByProjectId(scan.projectId);

      const scanResult = await this.scanExecutor({
        targetUrl: scan.targetUrl,
        options,
        checks,
        limits: {
          maxDepth: this.deps.env.scanMaxDepth,
          pageTimeoutMs: this.deps.env.scanPageTimeoutMs,
          totalTimeoutMs: this.deps.env.scanTotalTimeoutMs,
          maxRequestsPerScan: 250,
          maxLinksToCheck: 25,
        },
        security: {
          dnsLookup: this.dnsLookup,
          allowLoopbackForTest: this.allowLoopbackForTest,
        },
        onProgress: (stage, percent, message) => {
          safeUpdateProgress(stage, percent, message);
        },
      });

      if (this.isShuttingDown) {
        return;
      }

      safeUpdateProgress(
        'analysing_results',
        90,
        'Applying deterministic detection rules',
      );

      const evaluated = evaluateDetectionRules(scanResult.telemetry);

      safeUpdateProgress(
        'generating_diagnostics',
        95,
        'Generating evidence-grounded diagnostic report',
      );

      if (this.deps.diagnosticService) {
        await this.deps.diagnosticService.generateAndSaveReport({
          scanId,
          targetUrl: scan.targetUrl,
          summary: {
            healthScore: null,
            critical: evaluated.severityCounts.critical,
            high: evaluated.severityCounts.high,
            medium: evaluated.severityCounts.medium,
            low: evaluated.severityCounts.low,
            info: evaluated.severityCounts.info,
            pagesChecked: scanResult.pagesChecked,
            requestsChecked: scanResult.requestsChecked,
            durationMs: scanResult.durationMs,
          },
          issues: evaluated.issues,
          unreachableUrls: evaluated.unreachableUrls,
          notEvaluatedCheckIds: evaluated.notEvaluatedCheckIds,
        });
      }

      if (this.isShuttingDown) {
        return;
      }

      this.deps.scanRepo.completeScan({
        scanId,
        projectId: scan.projectId,
        completedAt: new Date().toISOString(),
        severityCounts: evaluated.severityCounts,
        pagesChecked: scanResult.pagesChecked,
        requestsChecked: scanResult.requestsChecked,
        durationMs: scanResult.durationMs,
        rootLoadTimeMs: scanResult.rootLoadTimeMs,
        unreachableUrls: evaluated.unreachableUrls,
        notEvaluatedCheckIds: evaluated.notEvaluatedCheckIds,
        pages: scanResult.telemetry.pages,
        checkResults: scanResult.telemetry.checkResults,
        issues: evaluated.issues,
      });
    } catch (err) {
      if (this.isShuttingDown) {
        return;
      }

      let code = 'SCAN_FAILED';
      let message = 'Scan execution failed unexpectedly.';

      if (err instanceof ScannerInfrastructureError) {
        code = err.code;
        message = err.message;
      } else if (err instanceof AppError) {
        code = err.code === 'VALIDATION_ERROR' ? 'SSRF_BLOCKED' : err.code;
        message = err.message;
      } else if (err instanceof Error) {
        message = err.message;
      }

      try {
        this.deps.scanRepo.failScan(
          scanId,
          code,
          message,
          new Date().toISOString(),
        );
      } catch {
        // Ignore DB close errors during teardown.
      }
    }
  }
}
