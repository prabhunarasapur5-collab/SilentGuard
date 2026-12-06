import type { DiagnosticRepository } from '../db/repositories/diagnosticRepository';
import type { ScanRepository } from '../db/repositories/scanRepository';
import { AppError } from '../middleware/errorHandler';
import type { DiagnosticReport } from '../types/api';
import { buildDeterministicDiagnosticReport } from './fallbackDiagnostics';
import type {
  DiagnosticGenerationInput,
  DiagnosticGeneratorFn,
  DiagnosticGeneratorResult,
} from './types';

export class DiagnosticService {
  constructor(
    private readonly scanRepo: ScanRepository,
    private readonly diagnosticRepo: DiagnosticRepository,
    private readonly generator: DiagnosticGeneratorFn,
  ) {}

  async generateAndSaveReport(
    input: DiagnosticGenerationInput,
  ): Promise<DiagnosticReport> {
    let result: DiagnosticGeneratorResult;
    try {
      result = await this.generator(input);
    } catch {
      result = buildDeterministicDiagnosticReport(
        input,
        'Diagnostics fell back to deterministic mode after generator error.',
      );
    }

    // Ensure scanId and grounded issue IDs are always enforced regardless of generator implementation.
    const validIds = new Set(input.issues.map((i) => i.id));
    const sanitizedReport: DiagnosticReport = {
      ...result.report,
      scanId: input.scanId,
      generatedAt: result.report.generatedAt || new Date().toISOString(),
      likelyCauses: result.report.likelyCauses
        .map((c) => ({
          ...c,
          basedOnIssueIds: c.basedOnIssueIds.filter((id) => validIds.has(id)),
        }))
        .filter((c) => c.basedOnIssueIds.length > 0),
    };

    this.diagnosticRepo.saveReport(sanitizedReport, result.provider);
    return sanitizedReport;
  }

  getReportForScan(scanId: string): DiagnosticReport {
    const scan = this.scanRepo.findById(scanId);
    if (!scan) {
      throw new AppError(404, 'NOT_FOUND', `Scan ${scanId} was not found.`);
    }

    if (scan.status === 'queued' || scan.status === 'running') {
      throw new AppError(
        409,
        'REPORT_NOT_READY',
        'Diagnostic report is not ready yet while the scan is still in progress.',
      );
    }

    const report = this.diagnosticRepo.findByScanId(scanId);
    if (!report) {
      throw new AppError(
        409,
        'REPORT_NOT_READY',
        'Diagnostic report has not been generated for this scan yet.',
      );
    }

    return report;
  }
}
