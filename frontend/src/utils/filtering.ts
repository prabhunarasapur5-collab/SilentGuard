import {
  DetectedIssue,
  IssueConfidence,
  IssueSeverity,
  IssueStatus,
  Project,
  Scan,
  ScanStatus,
  ScanSummary,
} from '../types/silentguard';

export interface IssueFilterCriteria {
  severity: IssueSeverity | 'all';
  status: IssueStatus | 'all';
  confidence: IssueConfidence | 'all';
  query: string;
}

const SEVERITY_ORDER: Record<IssueSeverity, number> = {
  [IssueSeverity.Critical]: 0,
  [IssueSeverity.High]: 1,
  [IssueSeverity.Medium]: 2,
  [IssueSeverity.Low]: 3,
  [IssueSeverity.Info]: 4,
};

export function filterIssues(
  issues: DetectedIssue[],
  criteria: IssueFilterCriteria
): DetectedIssue[] {
  const normalizedQuery = criteria.query.trim().toLowerCase();

  return issues
    .filter((issue) => {
      if (criteria.severity !== 'all' && issue.severity !== criteria.severity) {
        return false;
      }
      if (criteria.status !== 'all' && issue.status !== criteria.status) {
        return false;
      }
      if (criteria.confidence !== 'all' && issue.confidence !== criteria.confidence) {
        return false;
      }
      if (normalizedQuery) {
        const haystack = [
          issue.title,
          issue.pageUrl,
          issue.description,
          issue.suggestedInvestigation,
          issue.category,
          issue.diagnostic ?? '',
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(normalizedQuery);
      }
      return true;
    })
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

export function filterProjects(projects: Project[], query: string): Project[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return projects;
  return projects.filter(
    (project) =>
      project.name.toLowerCase().includes(normalized) ||
      project.url.toLowerCase().includes(normalized)
  );
}

export function getScanTotalIssues(summary: ScanSummary | null | undefined): number {
  if (!summary) return 0;
  return summary.critical + summary.high + summary.medium + summary.low + summary.info;
}

export function countIssuesBySeverity(
  issues: DetectedIssue[]
): Record<IssueSeverity, number> {
  const counts: Record<IssueSeverity, number> = {
    [IssueSeverity.Critical]: 0,
    [IssueSeverity.High]: 0,
    [IssueSeverity.Medium]: 0,
    [IssueSeverity.Low]: 0,
    [IssueSeverity.Info]: 0,
  };
  for (const issue of issues) {
    counts[issue.severity] += 1;
  }
  return counts;
}

export interface DashboardStats {
  totalApplications: number;
  totalScans: number;
  totalIssuesDetected: number;
  criticalIssues: number;
  highIssues: number;
  mediumIssues: number;
  lowIssues: number;
  infoIssues: number;
  averageHealthScore: number | null;
}

export function computeDashboardStats(projects: Project[], scans: Scan[]): DashboardStats {
  const totalApplications = projects.length;
  const totalScans = scans.length;

  const latestCompletedByProject = new Map<string, Scan>();
  const sortedCompleted = scans
    .filter((s) => s.status === ScanStatus.Completed && s.summary !== null)
    .sort(
      (a, b) =>
        new Date(b.completedAt ?? b.startedAt).getTime() -
        new Date(a.completedAt ?? a.startedAt).getTime()
    );

  for (const scan of sortedCompleted) {
    if (!latestCompletedByProject.has(scan.projectId)) {
      latestCompletedByProject.set(scan.projectId, scan);
    }
  }

  let criticalIssues = 0;
  let highIssues = 0;
  let mediumIssues = 0;
  let lowIssues = 0;
  let infoIssues = 0;

  for (const scan of latestCompletedByProject.values()) {
    if (!scan.summary) continue;
    criticalIssues += scan.summary.critical;
    highIssues += scan.summary.high;
    mediumIssues += scan.summary.medium;
    lowIssues += scan.summary.low;
    infoIssues += scan.summary.info;
  }

  const totalIssuesDetected =
    criticalIssues + highIssues + mediumIssues + lowIssues + infoIssues;

  const healthScores: number[] = [];
  for (const project of projects) {
    const score =
      project.latestScan?.healthScore ??
      latestCompletedByProject.get(project.id)?.summary?.healthScore ??
      null;
    if (score !== null) {
      healthScores.push(score);
    }
  }

  const averageHealthScore =
    healthScores.length > 0
      ? Math.round(healthScores.reduce((sum, val) => sum + val, 0) / healthScores.length)
      : null;

  return {
    totalApplications,
    totalScans,
    totalIssuesDetected,
    criticalIssues,
    highIssues,
    mediumIssues,
    lowIssues,
    infoIssues,
    averageHealthScore,
  };
}

export function formatDurationMs(durationMs: number | null | undefined): string {
  if (durationMs === null || durationMs === undefined) return '—';
  if (durationMs < 1000) return `${Math.round(durationMs)} ms`;
  return `${(durationMs / 1000).toFixed(2)} s`;
}

export function formatRelativeTime(isoDate: string | null | undefined): string {
  if (!isoDate) return 'Never scanned';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatTimestamp(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
