import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateProjectUrl,
  validateProjectName,
  validateProjectCheck,
} from './validators';
import { compareScans, deriveComparisonVerdict } from './comparison';
import { filterIssues, computeDashboardStats } from './filtering';
import { parseApiErrorBody } from '../services/apiClient';
import {
  DetectedIssue,
  IssueCategory,
  IssueConfidence,
  IssueSeverity,
  IssueStatus,
  Project,
  ProjectCheckType,
  Scan,
  ScanKind,
  ScanStageId,
  ScanStatus,
} from '../types/silentguard';

test('validateProjectUrl accepts valid HTTPS URL and normalizes trailing slash', () => {
  const result = validateProjectUrl('https://billing.acme.io/');
  assert.equal(result.valid, true);
  assert.equal(result.normalizedValue, 'https://billing.acme.io');
  assert.equal(result.warning, undefined);
});

test('validateProjectUrl auto-prepends https for bare domain', () => {
  const result = validateProjectUrl('checkout.example.com');
  assert.equal(result.valid, true);
  assert.equal(result.normalizedValue, 'https://checkout.example.com');
});

test('validateProjectUrl rejects empty, non-http, and malformed URLs', () => {
  assert.equal(validateProjectUrl('').valid, false);
  assert.equal(validateProjectUrl('ftp://files.example.com').valid, false);
  assert.equal(validateProjectUrl('not a url at all').valid, false);
  assert.equal(validateProjectUrl('https://justhost').valid, false);
});

test('validateProjectUrl warns on localhost and unencrypted http', () => {
  const local = validateProjectUrl('http://localhost:3000');
  assert.equal(local.valid, true);
  assert.ok(local.warning && local.warning.includes('private network'));

  const insecure = validateProjectUrl('http://staging.example.org');
  assert.equal(insecure.valid, true);
  assert.ok(insecure.warning && insecure.warning.includes('HTTP'));
});

test('validateProjectName enforces bounds', () => {
  assert.equal(validateProjectName('').valid, false);
  assert.equal(validateProjectName('A').valid, false);
  assert.equal(validateProjectName('Meridian Storefront').valid, true);
});

test('validateProjectCheck enforces same-origin pageUrl and required fields per type', () => {
  const projectUrl = 'https://app.example.com';

  const validVisible = validateProjectCheck(
    {
      type: ProjectCheckType.ElementVisible,
      name: 'Checkout CTA visible',
      pageUrl: '/cart',
      selector: '[data-testid="submit"]',
      severity: IssueSeverity.Critical,
      enabled: true,
    },
    projectUrl
  );
  assert.equal(validVisible.valid, true);
  assert.equal(validVisible.normalizedCheck?.pageUrl, 'https://app.example.com/cart');

  const validText = validateProjectCheck(
    {
      type: ProjectCheckType.TextPresent,
      name: 'Heading present',
      pageUrl: 'https://app.example.com/pricing',
      expectedText: 'Pricing',
      severity: IssueSeverity.High,
      enabled: true,
    },
    projectUrl
  );
  assert.equal(validText.valid, true);

  const crossOrigin = validateProjectCheck(
    {
      type: ProjectCheckType.ElementVisible,
      name: 'Cross origin check',
      pageUrl: 'https://other-domain.example.com/cart',
      selector: '#btn',
      severity: IssueSeverity.High,
      enabled: true,
    },
    projectUrl
  );
  assert.equal(crossOrigin.valid, false);
  assert.ok(crossOrigin.error?.includes('same') || crossOrigin.error?.includes('origin'));

  const missingSelector = validateProjectCheck(
    {
      type: ProjectCheckType.ElementVisible,
      name: 'Missing selector',
      pageUrl: '/cart',
      severity: IssueSeverity.High,
      enabled: true,
    },
    projectUrl
  );
  assert.equal(missingSelector.valid, false);

  const missingText = validateProjectCheck(
    {
      type: ProjectCheckType.TextPresent,
      name: 'Missing text',
      pageUrl: '/cart',
      severity: IssueSeverity.Medium,
      enabled: true,
    },
    projectUrl
  );
  assert.equal(missingText.valid, false);
});

test('parseApiErrorBody extracts structured /api/v1 error code, message, details, and requestId', () => {
  const parsed = parseApiErrorBody(
    {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request payload',
        details: [{ field: 'url', issue: 'must be https' }],
        requestId: 'req-123',
      },
    },
    400
  );
  assert.equal(parsed.code, 'VALIDATION_ERROR');
  assert.equal(parsed.requestId, 'req-123');
  assert.ok(parsed.message.includes('Invalid request payload'));
  assert.ok(parsed.message.includes('url: must be https'));
  assert.equal(parsed.details?.length, 1);
});

function makeIssue(
  id: string,
  fingerprint: string,
  severity: IssueSeverity,
  status: IssueStatus = IssueStatus.New,
  confidence: IssueConfidence = IssueConfidence.High
): DetectedIssue {
  return {
    id,
    fingerprint,
    title: `Issue ${fingerprint}`,
    description: `Description for ${fingerprint}`,
    category: IssueCategory.AssertionFailure,
    severity,
    confidence,
    status,
    pageUrl: `https://demo.example.com/${fingerprint}`,
    evidence: [
      {
        type: 'assertion_check',
        timestamp: '2026-12-01T10:00:00Z',
        message: 'Element not visible',
      },
    ],
    observedAt: '2026-12-01T10:00:00Z',
    suggestedInvestigation: 'Inspect selector rendering',
    diagnostic: null,
  };
}

function makeScan(
  id: string,
  healthScore: number | null,
  durationMs: number,
  issues: DetectedIssue[]
): Scan {
  return {
    id,
    projectId: 'proj-1',
    targetUrl: 'https://demo.example.com',
    status: ScanStatus.Completed,
    scanKind: ScanKind.FollowUp,
    startedAt: '2026-12-01T10:00:00Z',
    completedAt: '2026-12-01T10:01:00Z',
    progress: {
      stage: ScanStageId.Completed,
      percent: 100,
      message: 'Scan completed.',
    },
    summary: {
      healthScore,
      critical: issues.filter((i) => i.severity === IssueSeverity.Critical).length,
      high: issues.filter((i) => i.severity === IssueSeverity.High).length,
      medium: issues.filter((i) => i.severity === IssueSeverity.Medium).length,
      low: issues.filter((i) => i.severity === IssueSeverity.Low).length,
      info: issues.filter((i) => i.severity === IssueSeverity.Info).length,
      pagesChecked: 10,
      requestsChecked: 18,
      durationMs,
    },
    error: null,
  };
}

test('compareScans classifies new, resolved, persistent issues, loadTimeMs, and nullable healthScore', () => {
  const baseIssues = [
    makeIssue('b1', 'fp-persistent', IssueSeverity.High),
    makeIssue('b2', 'fp-resolved', IssueSeverity.Medium),
  ];
  const currIssues = [
    makeIssue('c1', 'fp-persistent', IssueSeverity.High, IssueStatus.Persistent),
    makeIssue('c2', 'fp-new', IssueSeverity.Critical, IssueStatus.New),
  ];

  const baseline = makeScan('scan-a', 86, 2000, baseIssues);
  const current = makeScan('scan-b', 74, 2600, currIssues);

  const diff = compareScans(baseline, current, baseIssues, currIssues);
  assert.ok(diff);
  assert.equal(diff.baselineScanId, 'scan-a');
  assert.equal(diff.currentScanId, 'scan-b');
  assert.deepEqual(diff.issueCounts, { new: 1, resolved: 1, persistent: 1, unknown: 0 });
  assert.equal(diff.healthScore?.before, 86);
  assert.equal(diff.healthScore?.after, 74);
  assert.equal(diff.healthScore?.delta, -12);
  assert.equal(diff.performance.loadTimeMs?.delta, 600);
  assert.equal(diff.performance.loadTimeMs?.deltaPercent, 30);
  assert.equal(deriveComparisonVerdict(diff), 'regression_detected');

  const nullHealthBase = makeScan('scan-n1', null, 1500, baseIssues);
  const nullHealthCurr = makeScan('scan-n2', null, 1400, [baseIssues[0]]);
  const nullDiff = compareScans(nullHealthBase, nullHealthCurr, baseIssues, [baseIssues[0]]);
  assert.ok(nullDiff);
  assert.equal(nullDiff.healthScore, null);
  assert.equal(deriveComparisonVerdict(nullDiff), 'improved');
});

test('filterIssues filters by severity, status, confidence, and search query', () => {
  const issues = [
    makeIssue('i1', 'checkout-cta', IssueSeverity.Critical, IssueStatus.New, IssueConfidence.High),
    makeIssue('i2', 'nav-404', IssueSeverity.Medium, IssueStatus.Persistent, IssueConfidence.Low),
  ];

  assert.equal(
    filterIssues(issues, {
      severity: IssueSeverity.Critical,
      status: 'all',
      confidence: 'all',
      query: '',
    }).length,
    1
  );
  assert.equal(
    filterIssues(issues, {
      severity: 'all',
      status: IssueStatus.Persistent,
      confidence: 'all',
      query: '',
    }).length,
    1
  );
  assert.equal(
    filterIssues(issues, {
      severity: 'all',
      status: 'all',
      confidence: IssueConfidence.Low,
      query: 'nav-404',
    }).length,
    1
  );
});

test('computeDashboardStats aggregates exact scan counts and handles null healthScore', () => {
  const p1Issues = [
    makeIssue('i1', 'fp-1', IssueSeverity.Critical),
    makeIssue('i2', 'fp-2', IssueSeverity.High),
  ];
  const p2Issues = [makeIssue('i3', 'fp-3', IssueSeverity.Low)];

  const s1 = makeScan('s1', null, 1800, p1Issues);
  s1.projectId = 'p1';
  const s2 = makeScan('s2', 94, 1200, p2Issues);
  s2.projectId = 'p2';

  const projects: Project[] = [
    {
      id: 'p1',
      name: 'App 1',
      url: 'https://one.example.com',
      createdAt: '2026-11-01T10:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z',
      checksCount: 2,
      latestScan: {
        id: 's1',
        status: ScanStatus.Completed,
        healthScore: null,
        completedAt: '2026-12-01T10:01:00Z',
      },
    },
    {
      id: 'p2',
      name: 'App 2',
      url: 'https://two.example.com',
      createdAt: '2026-11-15T10:00:00Z',
      updatedAt: '2026-12-02T10:00:00Z',
      checksCount: 1,
      latestScan: {
        id: 's2',
        status: ScanStatus.Completed,
        healthScore: 94,
        completedAt: '2026-12-02T10:01:00Z',
      },
    },
  ];

  const stats = computeDashboardStats(projects, [s1, s2]);
  assert.equal(stats.totalApplications, 2);
  assert.equal(stats.totalScans, 2);
  assert.equal(stats.totalIssuesDetected, 3);
  assert.equal(stats.criticalIssues, 1);
  assert.equal(stats.highIssues, 1);
  assert.equal(stats.lowIssues, 1);
  assert.equal(stats.averageHealthScore, 94);
});
