import {
  ComparisonLoadTimeDelta,
  DetectedIssue,
  Scan,
  ScanComparison,
} from '../types/silentguard';

export type ComparisonVerdict = 'regression_detected' | 'improved' | 'mixed_changes' | 'stable';

export function compareScans(
  baselineScan: Scan,
  currentScan: Scan,
  baselineIssues: DetectedIssue[],
  currentIssues: DetectedIssue[]
): ScanComparison | null {
  if (!baselineScan.summary || !currentScan.summary) {
    return null;
  }

  const baseByFingerprint = new Map<string, DetectedIssue>(
    baselineIssues.map((issue) => [issue.fingerprint, issue])
  );
  const currentByFingerprint = new Map<string, DetectedIssue>(
    currentIssues.map((issue) => [issue.fingerprint, issue])
  );

  const newIssues = currentIssues.filter((issue) => !baseByFingerprint.has(issue.fingerprint));
  const resolvedIssues = baselineIssues.filter(
    (issue) => !currentByFingerprint.has(issue.fingerprint)
  );
  const persistentIssues = currentIssues.filter((issue) =>
    baseByFingerprint.has(issue.fingerprint)
  );
  const unknownIssues: DetectedIssue[] = [];

  const beforeHealth = baselineScan.summary.healthScore;
  const afterHealth = currentScan.summary.healthScore;
  const healthScore =
    beforeHealth === null && afterHealth === null
      ? null
      : {
          before: beforeHealth,
          after: afterHealth,
          delta:
            beforeHealth !== null && afterHealth !== null
              ? Number((afterHealth - beforeHealth).toFixed(1))
              : null,
        };

  const beforeDuration = baselineScan.summary.durationMs;
  const afterDuration = currentScan.summary.durationMs;
  let loadTimeMs: ComparisonLoadTimeDelta | null = null;
  if (typeof beforeDuration === 'number' && typeof afterDuration === 'number') {
    const delta = afterDuration - beforeDuration;
    const deltaPercent =
      beforeDuration > 0 ? Number(((delta / beforeDuration) * 100).toFixed(1)) : null;
    loadTimeMs = {
      before: beforeDuration,
      after: afterDuration,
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
    healthScore,
    performance: {
      loadTimeMs,
    },
    newIssues,
    resolvedIssues,
    persistentIssues,
    unknownIssues,
  };
}

export function deriveComparisonVerdict(comparison: ScanComparison): ComparisonVerdict {
  const newCount = comparison.issueCounts.new;
  const resolvedCount = comparison.issueCounts.resolved;
  const healthDelta = comparison.healthScore?.delta ?? null;
  const loadDeltaPct = comparison.performance.loadTimeMs?.deltaPercent ?? null;

  if (newCount > 0 && resolvedCount === 0) {
    return 'regression_detected';
  }
  if (healthDelta !== null && healthDelta <= -5) {
    return 'regression_detected';
  }
  if (newCount === 0 && (resolvedCount > 0 || (healthDelta !== null && healthDelta > 0))) {
    return 'improved';
  }
  if (newCount > 0 && resolvedCount > 0) {
    return 'mixed_changes';
  }
  if (loadDeltaPct !== null && loadDeltaPct >= 15) {
    return 'regression_detected';
  }
  if (loadDeltaPct !== null && loadDeltaPct <= -15) {
    return 'improved';
  }
  return 'stable';
}
