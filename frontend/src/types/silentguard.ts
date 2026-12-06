export enum IssueSeverity {
  Critical = 'critical',
  High = 'high',
  Medium = 'medium',
  Low = 'low',
  Info = 'info',
}

export enum IssueCategory {
  Availability = 'availability',
  Navigation = 'navigation',
  BrokenLink = 'broken_link',
  BrowserError = 'browser_error',
  ApiFailure = 'api_failure',
  Performance = 'performance',
  AssertionFailure = 'assertion_failure',
  SecurityNotice = 'security_notice',
}

export enum IssueConfidence {
  High = 'high',
  Medium = 'medium',
  Low = 'low',
}

export enum IssueStatus {
  New = 'new',
  Persistent = 'persistent',
  Resolved = 'resolved',
}

export enum ScanStatus {
  Queued = 'queued',
  Running = 'running',
  Completed = 'completed',
  Failed = 'failed',
  Cancelled = 'cancelled',
}

export enum ScanKind {
  Baseline = 'baseline',
  FollowUp = 'follow_up',
}

export enum ScanStageId {
  Queued = 'queued',
  LaunchingBrowser = 'launching_browser',
  CheckingPages = 'checking_pages',
  CheckingRequests = 'checking_requests',
  CheckingLinks = 'checking_links',
  MeasuringPerformance = 'measuring_performance',
  AnalysingResults = 'analysing_results',
  GeneratingDiagnostics = 'generating_diagnostics',
  Completed = 'completed',
  Failed = 'failed',
}

export enum ProjectCheckType {
  TextPresent = 'text_present',
  ElementVisible = 'element_visible',
}

export type DataMode = 'demo' | 'live';

export interface Pagination {
  limit: number;
  offset: number;
  total: number;
}

export interface ApiErrorDetail {
  field: string;
  issue: string;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
    requestId?: string;
  };
}

export interface ProjectLatestScan {
  id: string;
  status: ScanStatus;
  healthScore: number | null;
  completedAt: string | null;
}

export interface Project {
  id: string;
  name: string;
  url: string;
  createdAt: string;
  updatedAt: string;
  checksCount: number;
  latestScan: ProjectLatestScan | null;
}

export interface RegisterProjectInput {
  name: string;
  url: string;
}

export interface ProjectCheck {
  id: string;
  type: ProjectCheckType;
  name: string;
  pageUrl: string;
  selector?: string;
  expectedText?: string;
  severity: IssueSeverity;
  enabled: boolean;
}

export type ProjectCheckInput = Omit<ProjectCheck, 'id'>;

export interface ScanProgress {
  stage: ScanStageId;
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
  code?: string;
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

export interface StartScanOptions {
  maxPages?: number;
  checkInternalLinks?: boolean;
  captureScreenshots?: boolean;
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
}

export interface DetectedIssue {
  id: string;
  fingerprint: string;
  title: string;
  description: string;
  category: IssueCategory;
  severity: IssueSeverity;
  confidence: IssueConfidence;
  status: IssueStatus;
  pageUrl: string;
  evidence: IssueEvidence[];
  observedAt: string;
  suggestedInvestigation: string;
  diagnostic: string | null;
}

export interface LikelyCause {
  text: string;
  confidence: IssueConfidence;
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

export interface ComparisonLoadTimeDelta {
  before: number | null;
  after: number | null;
  delta: number | null;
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
  } | null;
  performance: {
    loadTimeMs: ComparisonLoadTimeDelta | null;
  };
  newIssues: DetectedIssue[];
  resolvedIssues: DetectedIssue[];
  persistentIssues: DetectedIssue[];
  unknownIssues: DetectedIssue[];
}
