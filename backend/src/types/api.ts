export type ScanStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type ScanKind = 'baseline' | 'follow_up';

export type ProgressStage =
  | 'queued'
  | 'launching_browser'
  | 'checking_pages'
  | 'checking_requests'
  | 'checking_links'
  | 'measuring_performance'
  | 'analysing_results'
  | 'generating_diagnostics'
  | 'completed'
  | 'failed';

export type IssueCategory =
  | 'availability'
  | 'navigation'
  | 'broken_link'
  | 'browser_error'
  | 'api_failure'
  | 'performance'
  | 'assertion_failure'
  | 'security_notice';

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';

export type Confidence = 'high' | 'medium' | 'low';

export type IssueStatus = 'new' | 'persistent' | 'resolved';

export type CheckType = 'text_present' | 'element_visible';

export interface LatestScanSummary {
  id: string;
  status: 'completed';
  healthScore: number | null;
  completedAt: string;
}

export interface Project {
  id: string;
  name: string;
  url: string;
  createdAt: string;
  updatedAt: string;
  checksCount: number;
  latestScan: LatestScanSummary | null;
}

export interface ProjectCheck {
  id: string;
  type: CheckType;
  name: string;
  pageUrl: string;
  selector?: string;
  expectedText?: string;
  severity: Severity;
  enabled: boolean;
}

export interface ScanProgress {
  stage: ProgressStage;
  percent: number;
  message: string;
}

export interface ScanSummary {
  healthScore: number | null;
  critical: number;
  high: number;
  medium: number;
  low: number;
  info: number;
  pagesChecked: number;
  requestsChecked: number;
  durationMs: number;
}

export interface ScanError {
  code: string;
  message: string;
}

export interface Scan {
  id: string;
  projectId: string;
  targetUrl: string;
  status: ScanStatus;
  scanKind: ScanKind;
  startedAt: string;
  completedAt: string | null;
  progress: ScanProgress;
  summary: ScanSummary | null;
  error: ScanError | null;
}

export interface IssueEvidence {
  type: string;
  timestamp: string;
  message: string;
  url?: string;
  httpStatus?: number;
  selector?: string;
  expected?: string;
  observed?: string;
  method?: string;
  source?: string;
  metricName?: string;
  metricValue?: number;
}

export interface DetectedIssue {
  id: string;
  fingerprint: string;
  title: string;
  description: string;
  category: IssueCategory;
  severity: Severity;
  confidence: Confidence;
  status: IssueStatus;
  pageUrl: string;
  evidence: IssueEvidence[];
  observedAt: string;
  suggestedInvestigation: string;
  diagnostic: string | null;
}

export interface Pagination {
  limit: number;
  offset: number;
  total: number;
}

export interface LikelyCause {
  text: string;
  confidence: Confidence;
  basedOnIssueIds: string[];
}

export interface DiagnosticReport {
  scanId: string;
  generatedAt: string;
  summary: string;
  keyFindings: string[];
  likelyCauses: LikelyCause[];
  recommendedActions: string[];
  limitations: string[];
}

export interface PerformanceMetricDelta {
  before: number;
  after: number;
  delta: number;
  deltaPercent: number | null;
}

export interface ScanComparison {
  projectId: string;
  baselineScanId: string;
  currentScanId: string;
  comparedAt: string;
  issueCounts: {
    new: number;
    resolved: number;
    persistent: number;
    unknown: number;
  };
  healthScore: {
    before: number | null;
    after: number | null;
    delta: number | null;
  };
  performance: {
    loadTimeMs: PerformanceMetricDelta | null;
  };
  newIssues: DetectedIssue[];
  resolvedIssues: DetectedIssue[];
  persistentIssues: DetectedIssue[];
  unknownIssues: DetectedIssue[];
}
