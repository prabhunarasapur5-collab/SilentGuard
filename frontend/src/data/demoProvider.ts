import {
  DetectedIssue,
  DiagnosticReport,
  IssueCategory,
  IssueConfidence,
  IssueSeverity,
  IssueStatus,
  Project,
  ProjectCheck,
  ProjectCheckType,
  Scan,
  ScanKind,
  ScanStageId,
  ScanStatus,
} from '../types/silentguard';
import { countIssuesBySeverity } from '../utils/filtering';

export interface PipelineStageMeta {
  id: ScanStageId;
  index: number;
  label: string;
  pendingMessage: string;
  runningMessage: string;
  completedMessage: string;
  percent: number;
}

export const SCAN_PIPELINE_STAGES: PipelineStageMeta[] = [
  {
    id: ScanStageId.Queued,
    index: 1,
    label: 'Queued',
    pendingMessage: 'Waiting for scan worker slot.',
    runningMessage: 'Scan accepted and queued for execution.',
    completedMessage: 'Scan picked up by browser inspection worker.',
    percent: 5,
  },
  {
    id: ScanStageId.LaunchingBrowser,
    index: 2,
    label: 'Launching browser',
    pendingMessage: 'Awaiting isolated headless browser context.',
    runningMessage: 'Launching headless Chromium context and network listeners.',
    completedMessage: 'Headless browser context initialized.',
    percent: 15,
  },
  {
    id: ScanStageId.CheckingPages,
    index: 3,
    label: 'Checking pages',
    pendingMessage: 'Awaiting document load, navigation, and configured DOM assertions.',
    runningMessage: 'Loading target pages and evaluating configured DOM assertions.',
    completedMessage: 'Inspected reachable pages and evaluated configured assertions.',
    percent: 32,
  },
  {
    id: ScanStageId.CheckingRequests,
    index: 4,
    label: 'Checking requests',
    pendingMessage: 'Awaiting XHR/Fetch status and error inspection.',
    runningMessage: 'Inspecting browser network requests and API HTTP responses.',
    completedMessage: 'Audited observable XHR/Fetch responses and console traces.',
    percent: 48,
  },
  {
    id: ScanStageId.CheckingLinks,
    index: 5,
    label: 'Checking links',
    pendingMessage: 'Awaiting internal link and redirect verification.',
    runningMessage: 'Checking internal links for 4xx/5xx or unreachable targets.',
    completedMessage: 'Verified discovered internal links across inspected routes.',
    percent: 62,
  },
  {
    id: ScanStageId.MeasuringPerformance,
    index: 6,
    label: 'Measuring performance',
    pendingMessage: 'Awaiting page load timing measurements.',
    runningMessage: 'Measuring page load duration and response latency timings.',
    completedMessage: 'Recorded page load timings across inspected pages.',
    percent: 76,
  },
  {
    id: ScanStageId.AnalysingResults,
    index: 7,
    label: 'Analysing results',
    pendingMessage: 'Awaiting issue deduplication and severity classification.',
    runningMessage: 'Classifying findings, deduplicating fingerprints, and scoring summary.',
    completedMessage: 'Categorized findings by severity, confidence, and status.',
    percent: 88,
  },
  {
    id: ScanStageId.GeneratingDiagnostics,
    index: 8,
    label: 'Generating diagnostics',
    pendingMessage: 'Awaiting evidence-bounded diagnostic report synthesis.',
    runningMessage: 'Compiling evidence-grounded diagnostic explanations and actions.',
    completedMessage: 'Diagnostic report ready for review.',
    percent: 96,
  },
];

const DEMO_CHECKS_BY_PROJECT: Record<string, ProjectCheck[]> = {
  'proj-meridian-store': [
    {
      id: 'chk-m-01',
      type: ProjectCheckType.ElementVisible,
      name: 'Checkout submit button visible',
      pageUrl: 'https://checkout.meridian-retail.example/cart',
      selector: '[data-testid="checkout-submit"]',
      severity: IssueSeverity.Critical,
      enabled: true,
    },
    {
      id: 'chk-m-02',
      type: ProjectCheckType.TextPresent,
      name: 'Order summary heading rendered',
      pageUrl: 'https://checkout.meridian-retail.example/cart',
      selector: 'main h1',
      expectedText: 'Order Summary',
      severity: IssueSeverity.High,
      enabled: true,
    },
  ],
  'proj-northstar-portal': [
    {
      id: 'chk-n-01',
      type: ProjectCheckType.ElementVisible,
      name: 'Usage report table visible',
      pageUrl: 'https://portal.northstar-data.example/reports',
      selector: '[data-testid="usage-report-table"]',
      severity: IssueSeverity.High,
      enabled: true,
    },
  ],
  'proj-verve-docs': [
    {
      id: 'chk-v-01',
      type: ProjectCheckType.TextPresent,
      name: 'API Reference hero text present',
      pageUrl: 'https://docs.verve-api.example/',
      expectedText: 'API Reference',
      severity: IssueSeverity.Medium,
      enabled: true,
    },
  ],
};

const DEMO_PROJECTS: Project[] = [
  {
    id: 'proj-meridian-store',
    name: 'Meridian Storefront',
    url: 'https://checkout.meridian-retail.example',
    createdAt: '2026-11-18T09:15:00Z',
    updatedAt: '2026-12-04T07:42:00Z',
    checksCount: DEMO_CHECKS_BY_PROJECT['proj-meridian-store'].length,
    latestScan: {
      id: 'scan-meridian-204',
      status: ScanStatus.Completed,
      healthScore: 68,
      completedAt: '2026-12-04T07:42:00Z',
    },
  },
  {
    id: 'proj-northstar-portal',
    name: 'Northstar Customer Portal',
    url: 'https://portal.northstar-data.example',
    createdAt: '2026-11-22T14:20:00Z',
    updatedAt: '2026-12-04T06:18:00Z',
    checksCount: DEMO_CHECKS_BY_PROJECT['proj-northstar-portal'].length,
    latestScan: {
      id: 'scan-northstar-118',
      status: ScanStatus.Completed,
      healthScore: 81,
      completedAt: '2026-12-04T06:18:00Z',
    },
  },
  {
    id: 'proj-verve-docs',
    name: 'Verve Developer Docs',
    url: 'https://docs.verve-api.example',
    createdAt: '2026-11-26T11:00:00Z',
    updatedAt: '2026-12-03T22:10:00Z',
    checksCount: DEMO_CHECKS_BY_PROJECT['proj-verve-docs'].length,
    latestScan: {
      id: 'scan-verve-089',
      status: ScanStatus.Completed,
      healthScore: 95,
      completedAt: '2026-12-03T22:10:00Z',
    },
  },
];

const MERIDIAN_204_ISSUES: DetectedIssue[] = [
  {
    id: 'iss-m204-1',
    fingerprint: 'assertion-checkout-submit-missing',
    title: 'Configured assertion failed: checkout submit button not visible on /cart',
    description:
      'The /cart page returned HTTP 200 OK without throwing a page crash, but the configured element_visible assertion for [data-testid="checkout-submit"] failed because the button was not rendered in the DOM.',
    category: IssueCategory.AssertionFailure,
    severity: IssueSeverity.Critical,
    confidence: IssueConfidence.High,
    status: IssueStatus.New,
    pageUrl: 'https://checkout.meridian-retail.example/cart',
    evidence: [
      {
        type: 'assertion_check',
        timestamp: '2026-12-04T07:40:42Z',
        message: 'Element matched by [data-testid="checkout-submit"] was not visible after network idle.',
        url: 'https://checkout.meridian-retail.example/cart',
        httpStatus: 200,
        selector: '[data-testid="checkout-submit"]',
        expected: 'visible element',
        observed: '0 matching visible elements',
      },
    ],
    observedAt: '2026-12-04T07:40:42Z',
    suggestedInvestigation:
      'Inspect conditional rendering guards around the checkout submit button and verify whether an upstream cart-state response returned empty or errored silently.',
    diagnostic:
      'Although the /cart route returned HTTP 200, the missing submit button prevents visitors from advancing to payment—a silent failure that standard status-code uptime checks do not catch.',
  },
  {
    id: 'iss-m204-2',
    fingerprint: 'api-shipping-rates-503',
    title: 'Shipping rates API request returned HTTP 503 during checkout page load',
    description:
      'During page load on /cart, a background XHR request to /api/shipping/rates failed with HTTP 503 Service Unavailable, leaving the delivery section empty.',
    category: IssueCategory.ApiFailure,
    severity: IssueSeverity.High,
    confidence: IssueConfidence.High,
    status: IssueStatus.Persistent,
    pageUrl: 'https://checkout.meridian-retail.example/cart',
    evidence: [
      {
        type: 'network_response',
        timestamp: '2026-12-04T07:40:45Z',
        message: 'GET /api/shipping/rates responded with HTTP 503 Service Unavailable.',
        url: 'https://checkout.meridian-retail.example/api/shipping/rates',
        httpStatus: 503,
        expected: 'HTTP 2xx response',
        observed: 'HTTP 503',
      },
    ],
    observedAt: '2026-12-04T07:40:45Z',
    suggestedInvestigation:
      'Check shipping service health and error logs around 07:40 UTC, and ensure the frontend surfaces a visible fallback when carrier quotes fail.',
    diagnostic:
      'This HTTP 503 failure persisted across consecutive scans and directly correlates with the missing checkout progression controls.',
  },
  {
    id: 'iss-m204-3',
    fingerprint: 'perf-cart-load-regression',
    title: 'Page load duration on /cart exceeded 3.4s threshold',
    description:
      'Measured full page load time on /cart increased from 2,180 ms in the baseline scan to 3,420 ms in the latest scan.',
    category: IssueCategory.Performance,
    severity: IssueSeverity.Medium,
    confidence: IssueConfidence.Medium,
    status: IssueStatus.New,
    pageUrl: 'https://checkout.meridian-retail.example/cart',
    evidence: [
      {
        type: 'performance_timing',
        timestamp: '2026-12-04T07:41:10Z',
        message: 'Document load completed in 3,420 ms (threshold: 3,000 ms).',
        url: 'https://checkout.meridian-retail.example/cart',
        expected: '<= 3,000 ms',
        observed: '3,420 ms',
      },
    ],
    observedAt: '2026-12-04T07:41:10Z',
    suggestedInvestigation:
      'Review recently added third-party scripts or blocking JavaScript bundles loaded on /cart.',
    diagnostic:
      'Load time increased by +56.9% relative to the prior scan; verify bundle size changes in the latest deployment.',
  },
  {
    id: 'iss-m204-4',
    fingerprint: 'security-frame-headers-notice',
    title: 'Strict framing headers prevent inline preview embedding',
    description:
      'The target responds with X-Frame-Options: DENY and CSP frame-ancestors none. This is expected security practice for checkout flows.',
    category: IssueCategory.SecurityNotice,
    severity: IssueSeverity.Info,
    confidence: IssueConfidence.High,
    status: IssueStatus.Persistent,
    pageUrl: 'https://checkout.meridian-retail.example/',
    evidence: [
      {
        type: 'response_header',
        timestamp: '2026-12-04T07:40:20Z',
        message: 'Observed X-Frame-Options: DENY and Content-Security-Policy: frame-ancestors none.',
        url: 'https://checkout.meridian-retail.example/',
        httpStatus: 200,
      },
    ],
    observedAt: '2026-12-04T07:40:20Z',
    suggestedInvestigation: 'No remediation needed; retain strict framing protection on checkout routes.',
    diagnostic: null,
  },
];

const MERIDIAN_203_ISSUES: DetectedIssue[] = [
  MERIDIAN_204_ISSUES[1],
  {
    id: 'iss-m203-2',
    fingerprint: 'broken-link-returns-404',
    title: 'Broken internal link to /returns-policy returned HTTP 404',
    description:
      'Footer link on /cart pointed to /returns-policy which responded with HTTP 404 Not Found.',
    category: IssueCategory.BrokenLink,
    severity: IssueSeverity.Medium,
    confidence: IssueConfidence.High,
    status: IssueStatus.New,
    pageUrl: 'https://checkout.meridian-retail.example/cart',
    evidence: [
      {
        type: 'link_check',
        timestamp: '2026-12-02T18:09:12Z',
        message: 'Anchor href="/returns-policy" returned HTTP 404.',
        url: 'https://checkout.meridian-retail.example/returns-policy',
        httpStatus: 404,
        expected: 'HTTP 2xx/3xx',
        observed: 'HTTP 404',
      },
    ],
    observedAt: '2026-12-02T18:09:12Z',
    suggestedInvestigation: 'Update footer href or add a 301 redirect to /help/returns.',
    diagnostic: 'Confirmed broken internal navigation link discovered during link verification.',
  },
  MERIDIAN_204_ISSUES[3],
];

const NORTHSTAR_118_ISSUES: DetectedIssue[] = [
  {
    id: 'iss-n118-1',
    fingerprint: 'assertion-usage-table-missing',
    title: 'Configured assertion failed: usage report table not visible on /reports',
    description:
      'The /reports view loaded with HTTP 200 OK, but [data-testid="usage-report-table"] was absent from the rendered page.',
    category: IssueCategory.AssertionFailure,
    severity: IssueSeverity.High,
    confidence: IssueConfidence.High,
    status: IssueStatus.New,
    pageUrl: 'https://portal.northstar-data.example/reports',
    evidence: [
      {
        type: 'assertion_check',
        timestamp: '2026-12-04T06:17:04Z',
        message: 'Selector [data-testid="usage-report-table"] was not found on /reports.',
        url: 'https://portal.northstar-data.example/reports',
        httpStatus: 200,
        selector: '[data-testid="usage-report-table"]',
        expected: 'visible element',
        observed: 'element not present',
      },
    ],
    observedAt: '2026-12-04T06:17:04Z',
    suggestedInvestigation:
      'Inspect /reports hydration state and check whether the data query failed or stayed stuck in a loading state.',
    diagnostic:
      'The page returned HTTP 200 with no navigation failure, but users see a missing primary report table.',
  },
  {
    id: 'iss-n118-2',
    fingerprint: 'browser-error-tooltip-typeerror',
    title: 'Uncaught browser TypeError while rendering retention chart',
    description:
      'Console captured an uncaught TypeError when reading numeric formatting properties on null data points.',
    category: IssueCategory.BrowserError,
    severity: IssueSeverity.Medium,
    confidence: IssueConfidence.High,
    status: IssueStatus.Persistent,
    pageUrl: 'https://portal.northstar-data.example/reports',
    evidence: [
      {
        type: 'console_error',
        timestamp: '2026-12-04T06:17:08Z',
        message: "TypeError: Cannot read properties of null (reading 'toFixed') at formatValue (charts.js:412)",
        url: 'https://portal.northstar-data.example/reports',
      },
    ],
    observedAt: '2026-12-04T06:17:08Z',
    suggestedInvestigation: 'Add a null check in formatValue before calling .toFixed().',
    diagnostic: 'Unhandled runtime exception in chart formatting can halt component subtree rendering.',
  },
];

const NORTHSTAR_117_ISSUES: DetectedIssue[] = [NORTHSTAR_118_ISSUES[1]];

const VERVE_089_ISSUES: DetectedIssue[] = [
  {
    id: 'iss-v089-1',
    fingerprint: 'broken-link-changelog-anchor',
    title: 'Deprecated guide link /v1/migration returned HTTP 404',
    description: 'An internal link on /guides resolved to HTTP 404 Not Found.',
    category: IssueCategory.BrokenLink,
    severity: IssueSeverity.Low,
    confidence: IssueConfidence.High,
    status: IssueStatus.New,
    pageUrl: 'https://docs.verve-api.example/guides',
    evidence: [
      {
        type: 'link_check',
        timestamp: '2026-12-03T22:09:20Z',
        message: 'GET https://docs.verve-api.example/v1/migration returned HTTP 404.',
        url: 'https://docs.verve-api.example/v1/migration',
        httpStatus: 404,
      },
    ],
    observedAt: '2026-12-03T22:09:20Z',
    suggestedInvestigation: 'Update the link to /v2/migration or configure a redirect rule.',
    diagnostic: 'All core docs pages loaded quickly; only one legacy guide link returned 404.',
  },
];

function summarizeIssues(
  issues: DetectedIssue[],
  healthScore: number | null,
  pagesChecked: number,
  requestsChecked: number,
  durationMs: number
) {
  const counts = countIssuesBySeverity(issues);
  return {
    healthScore,
    critical: counts[IssueSeverity.Critical],
    high: counts[IssueSeverity.High],
    medium: counts[IssueSeverity.Medium],
    low: counts[IssueSeverity.Low],
    info: counts[IssueSeverity.Info],
    pagesChecked,
    requestsChecked,
    durationMs,
  };
}

const DEMO_ISSUES_BY_SCAN: Record<string, DetectedIssue[]> = {
  'scan-meridian-204': MERIDIAN_204_ISSUES,
  'scan-meridian-203': MERIDIAN_203_ISSUES,
  'scan-northstar-118': NORTHSTAR_118_ISSUES,
  'scan-northstar-117': NORTHSTAR_117_ISSUES,
  'scan-verve-089': VERVE_089_ISSUES,
};

const DEMO_SCANS: Scan[] = [
  {
    id: 'scan-meridian-204',
    projectId: 'proj-meridian-store',
    targetUrl: 'https://checkout.meridian-retail.example',
    status: ScanStatus.Completed,
    scanKind: ScanKind.FollowUp,
    startedAt: '2026-12-04T07:40:12Z',
    completedAt: '2026-12-04T07:42:00Z',
    progress: {
      stage: ScanStageId.Completed,
      percent: 100,
      message: 'Scan completed with 4 findings.',
    },
    summary: summarizeIssues(MERIDIAN_204_ISSUES, 68, 12, 24, 3420),
    error: null,
  },
  {
    id: 'scan-meridian-203',
    projectId: 'proj-meridian-store',
    targetUrl: 'https://checkout.meridian-retail.example',
    status: ScanStatus.Completed,
    scanKind: ScanKind.Baseline,
    startedAt: '2026-12-02T18:08:20Z',
    completedAt: '2026-12-02T18:10:00Z',
    progress: {
      stage: ScanStageId.Completed,
      percent: 100,
      message: 'Baseline scan completed with 3 findings.',
    },
    summary: summarizeIssues(MERIDIAN_203_ISSUES, 84, 12, 22, 2180),
    error: null,
  },
  {
    id: 'scan-northstar-118',
    projectId: 'proj-northstar-portal',
    targetUrl: 'https://portal.northstar-data.example',
    status: ScanStatus.Completed,
    scanKind: ScanKind.FollowUp,
    startedAt: '2026-12-04T06:16:30Z',
    completedAt: '2026-12-04T06:18:00Z',
    progress: {
      stage: ScanStageId.Completed,
      percent: 100,
      message: 'Scan completed with 2 findings.',
    },
    summary: summarizeIssues(NORTHSTAR_118_ISSUES, 81, 10, 17, 1940),
    error: null,
  },
  {
    id: 'scan-northstar-117',
    projectId: 'proj-northstar-portal',
    targetUrl: 'https://portal.northstar-data.example',
    status: ScanStatus.Completed,
    scanKind: ScanKind.Baseline,
    startedAt: '2026-12-01T11:28:15Z',
    completedAt: '2026-12-01T11:30:00Z',
    progress: {
      stage: ScanStageId.Completed,
      percent: 100,
      message: 'Baseline scan completed with 1 finding.',
    },
    summary: summarizeIssues(NORTHSTAR_117_ISSUES, 90, 10, 16, 1810),
    error: null,
  },
  {
    id: 'scan-verve-089',
    projectId: 'proj-verve-docs',
    targetUrl: 'https://docs.verve-api.example',
    status: ScanStatus.Completed,
    scanKind: ScanKind.Baseline,
    startedAt: '2026-12-03T22:08:40Z',
    completedAt: '2026-12-03T22:10:00Z',
    progress: {
      stage: ScanStageId.Completed,
      percent: 100,
      message: 'Baseline scan completed with 1 low-severity finding.',
    },
    summary: summarizeIssues(VERVE_089_ISSUES, 95, 18, 9, 1120),
    error: null,
  },
];

export function buildDemoDiagnosticReport(
  scan: Scan,
  issues: DetectedIssue[]
): DiagnosticReport {
  const highOrCritical = issues.filter(
    (i) => i.severity === IssueSeverity.Critical || i.severity === IssueSeverity.High
  );

  const keyFindings =
    issues.length > 0
      ? issues.map((i) => `[${i.severity.toUpperCase()}] ${i.title} (${i.pageUrl})`)
      : ['No issues were recorded across the inspected public pages and requests.'];

  const likelyCauses =
    issues.length > 0
      ? issues.slice(0, 4).map((i) => ({
          text: i.diagnostic ?? i.description,
          confidence: i.confidence,
          basedOnIssueIds: [i.id],
        }))
      : [];

  const recommendedActions =
    highOrCritical.length > 0
      ? highOrCritical.map((i) => i.suggestedInvestigation)
      : issues.length > 0
        ? issues.map((i) => i.suggestedInvestigation)
        : ['Continue running follow-up scans after deployments to catch regressions early.'];

  const summary =
    issues.length === 0
      ? `Demo scan of ${scan.targetUrl} completed with zero detected issues across ${scan.summary?.pagesChecked ?? 0} inspected pages.`
      : `Demo scan of ${scan.targetUrl} recorded ${issues.length} issue(s) (${scan.summary?.critical ?? 0} critical, ${scan.summary?.high ?? 0} high) across ${scan.summary?.pagesChecked ?? 0} pages and ${scan.summary?.requestsChecked ?? 0} network requests.`;

  return {
    scanId: scan.id,
    generatedAt: scan.completedAt ?? new Date().toISOString(),
    summary,
    keyFindings,
    likelyCauses,
    recommendedActions,
    limitations: [
      'Demo data: generated from local sample fixtures rather than a live backend scan.',
      'Public URL scanning inspects externally observable pages, browser errors, network responses, links, timings, and configured DOM assertions only.',
      'Configured assertions on pages that fail to load are marked not_evaluated rather than passed or failed.',
      'SilentGuard is strictly read-only and never edits or mutates your source code.',
    ],
  };
}

export function createDemoCompletedScan(
  project: Project,
  scanId: string,
  scanKind: ScanKind,
  checks: ProjectCheck[]
): { scan: Scan; issues: DetectedIssue[]; report: DiagnosticReport } {
  const now = new Date().toISOString();
  const enabledChecks = checks.filter((c) => c.enabled);
  const firstCheck = enabledChecks[0];

  const issues: DetectedIssue[] = [
    ...(firstCheck
      ? [
          {
            id: `${scanId}-iss-1`,
            fingerprint: `${project.id}-check-${firstCheck.id}`,
            title: `Demo assertion notice: "${firstCheck.name}" returned missing content on ${firstCheck.pageUrl}`,
            description:
              firstCheck.type === ProjectCheckType.ElementVisible
                ? `Demo scan evaluated element_visible check "${firstCheck.name}" (${firstCheck.selector ?? 'selector'}) and simulated a missing element on an HTTP 200 page.`
                : `Demo scan evaluated text_present check "${firstCheck.name}" expecting "${firstCheck.expectedText ?? ''}" and simulated missing text on an HTTP 200 page.`,
            category: IssueCategory.AssertionFailure,
            severity: firstCheck.severity,
            confidence: IssueConfidence.High,
            status: IssueStatus.New,
            pageUrl: firstCheck.pageUrl,
            evidence: [
              {
                type: 'assertion_check',
                timestamp: now,
                message: `Configured assertion "${firstCheck.name}" failed in Demo Mode simulation.`,
                url: firstCheck.pageUrl,
                httpStatus: 200,
                selector: firstCheck.selector,
                expected: firstCheck.expectedText ?? 'visible element',
                observed: 'not found in rendered DOM (Demo data)',
              },
            ],
            observedAt: now,
            suggestedInvestigation:
              'Verify the selector or expected text against the deployed DOM and inspect client-side rendering logs.',
            diagnostic:
              'Demo simulation illustrating how SilentGuard flags missing expected DOM content even when HTTP 200 OK is returned.',
          },
        ]
      : []),
    {
      id: `${scanId}-iss-2`,
      fingerprint: `${project.id}-demo-slow-load`,
      title: 'Page load timing approached 2.6s during initial load (Demo data)',
      description:
        'Demo scan measured an initial page load duration of 2,580 ms on the target entry route.',
      category: IssueCategory.Performance,
      severity: IssueSeverity.Medium,
      confidence: IssueConfidence.Medium,
      status: IssueStatus.New,
      pageUrl: project.url,
      evidence: [
        {
          type: 'performance_timing',
          timestamp: now,
          message: 'Simulated document load duration: 2,580 ms.',
          url: project.url,
          expected: '<= 2,500 ms',
          observed: '2,580 ms',
        },
      ],
      observedAt: now,
      suggestedInvestigation:
        'Audit render-blocking scripts, large hero images, and caching headers on the entry route.',
      diagnostic: 'Connect Live API mode to measure actual headless browser load timings.',
    },
  ];

  const healthScore = firstCheck ? 78 : 88;
  const scan: Scan = {
    id: scanId,
    projectId: project.id,
    targetUrl: project.url,
    status: ScanStatus.Completed,
    scanKind,
    startedAt: new Date(Date.now() - 5000).toISOString(),
    completedAt: now,
    progress: {
      stage: ScanStageId.Completed,
      percent: 100,
      message: `Demo scan completed with ${issues.length} finding(s).`,
    },
    summary: summarizeIssues(issues, healthScore, 8, 12, 2580),
    error: null,
  };

  return {
    scan,
    issues,
    report: buildDemoDiagnosticReport(scan, issues),
  };
}

export const demoProvider = {
  getInitialProjects(): Project[] {
    return DEMO_PROJECTS.map((p) => ({
      ...p,
      latestScan: p.latestScan ? { ...p.latestScan } : null,
    }));
  },
  getInitialScans(): Scan[] {
    return DEMO_SCANS.map((s) => ({
      ...s,
      progress: { ...s.progress },
      summary: s.summary ? { ...s.summary } : null,
      error: s.error ? { ...s.error } : null,
    }));
  },
  getInitialChecks(): Record<string, ProjectCheck[]> {
    const out: Record<string, ProjectCheck[]> = {};
    for (const [projectId, checks] of Object.entries(DEMO_CHECKS_BY_PROJECT)) {
      out[projectId] = checks.map((c) => ({ ...c }));
    }
    return out;
  },
  getInitialIssues(): Record<string, DetectedIssue[]> {
    const out: Record<string, DetectedIssue[]> = {};
    for (const [scanId, issues] of Object.entries(DEMO_ISSUES_BY_SCAN)) {
      out[scanId] = issues.map((i) => ({
        ...i,
        evidence: i.evidence.map((e) => ({ ...e })),
      }));
    }
    return out;
  },
  buildDiagnosticReport: buildDemoDiagnosticReport,
  createDemoCompletedScan,
};
