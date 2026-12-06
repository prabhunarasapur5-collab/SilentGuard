export type ScanStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type ScanKind = 'baseline' | 'follow_up';

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';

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

export interface Pagination {
  limit: number;
  offset: number;
  total: number;
}
