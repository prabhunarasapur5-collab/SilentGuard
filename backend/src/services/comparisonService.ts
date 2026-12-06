import type { CheckRepository } from '../db/repositories/checkRepository';
import type { IssueRepository } from '../db/repositories/issueRepository';
import type { ScanRepository } from '../db/repositories/scanRepository';
import { normalizeUrlForFingerprint } from '../detection/fingerprint';
import { AppError } from '../middleware/errorHandler';
import { compareScansQuerySchema } from '../schemas/scan.schema';
import type {
  DetectedIssue,
  PerformanceMetricDelta,
  ScanComparison,
} from '../types/api';

export class ComparisonService {
  constructor(
    private readonly scanRepo: ScanRepository,
    private readonly issueRepo: IssueRepository,
    private readonly checkRepo: CheckRepository,
  ) {}

  compareScans(currentScanId: string, rawQuery: unknown): ScanComparison {
    const { against: baselineScanId } = compareScansQuerySchema.parse(
      rawQuery ?? {},
    );

    const currentScan = this.scanRepo.findById(currentScanId);
    if (!currentScan) {
      throw new AppError(
        404,
        'NOT_FOUND',
        `Scan ${currentScanId} was not found.`,
      );
    }

    const baselineScan = this.scanRepo.findById(baselineScanId);
    if (!baselineScan) {
      throw new AppError(
        404,
        'NOT_FOUND',
        `Baseline scan ${baselineScanId} was not found.`,
      );
    }

    if (currentScan.projectId !== baselineScan.projectId) {
      throw new AppError(
        409,
        'CONFLICT',
        'Cannot compare scans belonging to different projects.',
      );
    }

    if (
      currentScan.status !== 'completed' ||
      baselineScan.status !== 'completed'
    ) {
      throw new AppError(
        409,
        'CONFLICT',
        'Both scans must be completed before comparing.',
      );
    }

    const baselineIssues = this.issueRepo.listByScanId(baselineScan.id);
    const currentIssues = this.issueRepo.listByScanId(currentScan.id);

    const baselineByFp = new Map<string, DetectedIssue>();
    for (const issue of baselineIssues) {
      baselineByFp.set(issue.fingerprint, issue);
    }

    const currentByFp = new Map<string, DetectedIssue>();
    for (const issue of currentIssues) {
      currentByFp.set(issue.fingerprint, issue);
    }

    const currentMeta = this.scanRepo.findMetadataById(currentScan.id);
    const baselineMeta = this.scanRepo.findMetadataById(baselineScan.id);

    const unreachablePageSet = new Set<string>();
    for (const u of currentMeta?.unreachableUrls ?? []) {
      unreachablePageSet.add(normalizeUrlForFingerprint(u));
    }
    for (const u of this.scanRepo.listFailedPageUrlsByScanId(currentScan.id)) {
      unreachablePageSet.add(normalizeUrlForFingerprint(u));
    }

    const notEvaluatedCheckIds = new Set<string>(
      currentMeta?.notEvaluatedCheckIds ?? [],
    );

    for (const chkRes of this.scanRepo.listCheckResultsByScanId(
      currentScan.id,
    )) {
      if (
        chkRes.status === 'not_evaluated' ||
        notEvaluatedCheckIds.has(chkRes.checkId)
      ) {
        notEvaluatedCheckIds.add(chkRes.checkId);
        unreachablePageSet.add(normalizeUrlForFingerprint(chkRes.pageUrl));
      }
    }

    if (notEvaluatedCheckIds.size > 0) {
      for (const check of this.checkRepo.listByProjectId(
        currentScan.projectId,
      )) {
        if (notEvaluatedCheckIds.has(check.id)) {
          unreachablePageSet.add(normalizeUrlForFingerprint(check.pageUrl));
        }
      }
    }

    const newIssues: DetectedIssue[] = [];
    const persistentIssues: DetectedIssue[] = [];
    const resolvedIssues: DetectedIssue[] = [];
    const unknownIssues: DetectedIssue[] = [];

    for (const curr of currentIssues) {
      if (baselineByFp.has(curr.fingerprint)) {
        persistentIssues.push({ ...curr, status: 'persistent' });
      } else {
        newIssues.push({ ...curr, status: 'new' });
      }
    }

    for (const base of baselineIssues) {
      if (currentByFp.has(base.fingerprint)) {
        continue;
      }

      const normPageUrl = normalizeUrlForFingerprint(base.pageUrl);
      const pageWasUnreachable = unreachablePageSet.has(normPageUrl);

      if (pageWasUnreachable) {
        unknownIssues.push({ ...base });
      } else {
        resolvedIssues.push({ ...base, status: 'resolved' });
      }
    }

    const beforeScore = baselineScan.summary?.healthScore ?? null;
    const afterScore = currentScan.summary?.healthScore ?? null;
    const scoreDelta =
      beforeScore !== null && afterScore !== null
        ? afterScore - beforeScore
        : null;

    const beforeLoad = baselineMeta?.loadTimeMs ?? null;
    const afterLoad = currentMeta?.loadTimeMs ?? null;
    let loadTimeMs: PerformanceMetricDelta | null = null;

    if (beforeLoad !== null && afterLoad !== null) {
      const delta = Number((afterLoad - beforeLoad).toFixed(2));
      const deltaPercent =
        beforeLoad === 0
          ? null
          : Number((((afterLoad - beforeLoad) / beforeLoad) * 100).toFixed(2));
      loadTimeMs = {
        before: beforeLoad,
        after: afterLoad,
        delta,
        deltaPercent,
      };
    }

    return {
      projectId: currentScan.projectId,
      baselineScanId: baselineScan.id,
      currentScanId: currentScan.id,
      comparedAt: new Date().toISOString(),
      issueCounts: {
        new: newIssues.length,
        resolved: resolvedIssues.length,
        persistent: persistentIssues.length,
        unknown: unknownIssues.length,
      },
      healthScore: {
        before: beforeScore,
        after: afterScore,
        delta: scoreDelta,
      },
      performance: {
        loadTimeMs,
      },
      newIssues,
      resolvedIssues,
      persistentIssues,
      unknownIssues,
    };
  }
}
