import { randomUUID } from 'node:crypto';
import type { EnvConfig } from '../config/env';
import type { ProjectRepository } from '../db/repositories/projectRepository';
import type { ScanRepository } from '../db/repositories/scanRepository';
import { AppError } from '../middleware/errorHandler';
import {
  normalizeScanOptions,
  startScanSchema,
} from '../schemas/scan.schema';
import type { Scan } from '../types/api';
import type { ScanWorker } from '../workers/scanWorker';

export class ScanService {
  constructor(
    private readonly env: EnvConfig,
    private readonly projectRepo: ProjectRepository,
    private readonly scanRepo: ScanRepository,
    private readonly scanWorker: ScanWorker,
  ) {}

  startScan(projectId: string, rawBody: unknown): Scan {
    const project = this.projectRepo.findById(projectId);
    if (!project) {
      throw new AppError(
        404,
        'NOT_FOUND',
        `Project ${projectId} was not found.`,
      );
    }

    const parsed = startScanSchema.parse(rawBody ?? {});
    const options = normalizeScanOptions(
      parsed,
      this.env.scanMaxPagesDefault,
      this.env.scanMaxPagesLimit,
    );

    if (this.scanRepo.hasActiveScan(projectId)) {
      throw new AppError(
        409,
        'SCAN_ALREADY_ACTIVE',
        'A scan is already queued or running for this project.',
      );
    }

    const scan = this.scanRepo.createQueuedScan({
      id: `scn_${randomUUID()}`,
      projectId,
      targetUrl: project.url,
      startedAt: new Date().toISOString(),
      options,
    });

    this.scanWorker.enqueue(scan.id);
    return scan;
  }

  getScanById(scanId: string): Scan {
    const scan = this.scanRepo.findById(scanId);
    if (!scan) {
      throw new AppError(404, 'NOT_FOUND', `Scan ${scanId} was not found.`);
    }
    return scan;
  }
}
