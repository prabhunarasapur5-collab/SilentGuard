import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FileText,
  GitCompare,
  Search,
  Shield,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { WorkspaceLayout } from '../components/WorkspaceLayout';
import { SpotlightCard } from '../components/SpotlightCard';
import {
  ConfidenceLabel,
  DemoDataBadge,
  IssueStatusLabel,
  SeverityLabel,
} from '../components/SeverityLabel';
import {
  DetectedIssue,
  IssueConfidence,
  IssueSeverity,
  IssueStatus,
} from '../types/silentguard';
import {
  countIssuesBySeverity,
  filterIssues,
  formatDurationMs,
  formatTimestamp,
} from '../utils/filtering';

interface ScanResultsPageProps {
  scanId: string;
}

const SEVERITY_TABS: Array<{ id: IssueSeverity | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: IssueSeverity.Critical, label: 'Critical' },
  { id: IssueSeverity.High, label: 'High' },
  { id: IssueSeverity.Medium, label: 'Medium' },
  { id: IssueSeverity.Low, label: 'Low' },
  { id: IssueSeverity.Info, label: 'Info' },
];

const SEVERITY_COLORS: Record<IssueSeverity, string> = {
  [IssueSeverity.Critical]: '#EF4444',
  [IssueSeverity.High]: '#F97316',
  [IssueSeverity.Medium]: '#F59E0B',
  [IssueSeverity.Low]: '#38BDF8',
  [IssueSeverity.Info]: '#64748B',
};

export function ScanResultsPage({ scanId }: ScanResultsPageProps) {
  const {
    dataMode,
    getScanById,
    getProjectById,
    issuesByScan,
    loadScanIssues,
    navigate,
  } = useApp();
  const scan = getScanById(scanId);
  const project = scan ? getProjectById(scan.projectId) : undefined;

  const cachedIssues = issuesByScan[scanId];
  const [issuesState, setIssuesState] = useState<{
    scanId: string;
    items: DetectedIssue[];
  } | null>(() => (cachedIssues ? { scanId, items: cachedIssues } : null));
  const [loadingIssues, setLoadingIssues] = useState(cachedIssues === undefined);
  const [severityFilter, setSeverityFilter] = useState<IssueSeverity | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<IssueStatus | 'all'>('all');
  const [confidenceFilter, setConfidenceFilter] = useState<IssueConfidence | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIssueId, setExpandedIssueId] = useState<string | null>(null);

  const issues = useMemo(
    () =>
      issuesState?.scanId === scanId
        ? issuesState.items
        : (cachedIssues ?? []),
    [cachedIssues, issuesState, scanId]
  );
  const hasLoadedForScan =
    issuesState?.scanId === scanId || cachedIssues !== undefined;
  const showInitialLoading = !hasLoadedForScan && loadingIssues;

  useEffect(() => {
    setExpandedIssueId(null);
    let cancelled = false;
    setLoadingIssues(true);
    void loadScanIssues(scanId).then((loaded) => {
      if (!cancelled) {
        setIssuesState({ scanId, items: loaded });
        setLoadingIssues(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadScanIssues, scanId]);

  const filteredIssues = useMemo(
    () =>
      filterIssues(issues, {
        severity: severityFilter,
        status: statusFilter,
        confidence: confidenceFilter,
        query: searchQuery,
      }),
    [issues, severityFilter, statusFilter, confidenceFilter, searchQuery]
  );

  if (!scan || !scan.summary) {
    return (
      <WorkspaceLayout breadcrumbs={['SilentGuard', 'Scan Results']}>
        <div className="rounded-xl border border-[#1F2735] bg-[#11151D] p-10 text-center space-y-4">
          <h1 className="font-display text-lg font-semibold text-white">
            Scan results unavailable
          </h1>
          <p className="text-sm text-slate-400">
            This scan either has not finished yet or could not be retrieved from the backend.
          </p>
          <button
            type="button"
            onClick={() => navigate({ page: 'dashboard' })}
            className="rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500"
          >
            Back to Dashboard
          </button>
        </div>
      </WorkspaceLayout>
    );
  }

  const summary = scan.summary;
  const counts = issues.length > 0 ? countIssuesBySeverity(issues) : {
    [IssueSeverity.Critical]: summary.critical,
    [IssueSeverity.High]: summary.high,
    [IssueSeverity.Medium]: summary.medium,
    [IssueSeverity.Low]: summary.low,
    [IssueSeverity.Info]: summary.info,
  };

  const chartData = [
    { name: 'Critical', count: counts[IssueSeverity.Critical], color: SEVERITY_COLORS[IssueSeverity.Critical] },
    { name: 'High', count: counts[IssueSeverity.High], color: SEVERITY_COLORS[IssueSeverity.High] },
    { name: 'Medium', count: counts[IssueSeverity.Medium], color: SEVERITY_COLORS[IssueSeverity.Medium] },
    { name: 'Low', count: counts[IssueSeverity.Low], color: SEVERITY_COLORS[IssueSeverity.Low] },
    { name: 'Info', count: counts[IssueSeverity.Info], color: SEVERITY_COLORS[IssueSeverity.Info] },
  ];

  const activeExpandedId = expandedIssueId ?? filteredIssues[0]?.id ?? null;
  const displayName = project?.name ?? scan.targetUrl;

  return (
    <WorkspaceLayout
      breadcrumbs={['SilentGuard', displayName, 'Scan Results']}
      primaryAction={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate({ page: 'history', projectId: scan.projectId })}
            className="sg-press inline-flex items-center gap-2 rounded-md border border-white/[0.1] bg-[#11131A] px-4 py-2 text-xs font-medium text-[#F8FAFC] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:bg-[#171A24] hover:border-white/[0.18] whitespace-nowrap"
          >
            <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
            Compare Releases
          </button>
          <button
            type="button"
            onClick={() => navigate({ page: 'diagnostic-report', scanId: scan.id })}
            className="sg-press inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-[#F8FAFC] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] hover:bg-blue-500 whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Diagnostic Report
          </button>
        </div>
      }
    >
      <div className="space-y-8">
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs text-[#94A3B8] tabular-nums">
              {scan.targetUrl} · {scan.id} · {formatTimestamp(scan.startedAt)}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-bold tracking-[-0.03em] text-[#F8FAFC]">
                {displayName} — Scan Results
              </h1>
              {dataMode === 'demo' && <DemoDataBadge />}
            </div>
            <p className="mt-2 text-sm text-slate-300 max-w-3xl leading-relaxed">
              {scan.progress.message}
            </p>
          </div>
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SpotlightCard className="p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-[#94A3B8]">
                  {summary.healthScore !== null ? 'Health Score' : 'Severity Breakdown'}
                </p>
                {dataMode === 'demo' && <DemoDataBadge />}
              </div>
              {summary.healthScore !== null ? (
                <>
                  <p className="mt-2 font-mono text-2xl font-bold text-[#F8FAFC] tabular-nums">
                    {summary.healthScore}%
                  </p>
                  <p className="mt-1 font-mono text-xs text-[#94A3B8] tabular-nums">
                    {summary.critical}C / {summary.high}H / {summary.medium}M / {summary.low}L
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-2 font-mono text-lg font-bold text-[#F8FAFC] tabular-nums">
                    <span className="text-red-400">{summary.critical}C</span>{' '}
                    <span className="text-orange-400">{summary.high}H</span>{' '}
                    <span className="text-amber-400">{summary.medium}M</span>{' '}
                    <span className="text-sky-400">{summary.low}L</span>
                  </p>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    Health score not emitted for this scan
                  </p>
                </>
              )}
            </SpotlightCard>

            <SpotlightCard className="p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-[#94A3B8]">Critical &amp; High Issues</p>
                {dataMode === 'demo' && <DemoDataBadge />}
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-red-400 tabular-nums">
                {summary.critical + summary.high}
              </p>
              <p className="mt-1 font-mono text-xs text-[#94A3B8] tabular-nums">
                {summary.critical} critical · {summary.high} high
              </p>
            </SpotlightCard>

            <SpotlightCard className="p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-[#94A3B8]">Pages &amp; Requests Checked</p>
                {dataMode === 'demo' && <DemoDataBadge />}
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-[#F8FAFC] tabular-nums">
                {summary.pagesChecked} pages
              </p>
              <p className="mt-1 font-mono text-xs text-[#94A3B8] tabular-nums">
                {summary.requestsChecked} network requests inspected
              </p>
            </SpotlightCard>

            <SpotlightCard className="p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-[#94A3B8]">Scan Duration</p>
                {dataMode === 'demo' && <DemoDataBadge />}
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-[#F8FAFC] tabular-nums">
                {formatDurationMs(summary.durationMs)}
              </p>
              <p className="mt-1 text-xs text-[#94A3B8] capitalize">
                {scan.scanKind.replace('_', ' ')} scan
              </p>
            </SpotlightCard>

            <div className="sm:col-span-2 rounded-xl border border-white/[0.08] bg-[#0D0F16] p-4 flex items-start gap-3 text-xs text-[#94A3B8]">
              <Shield className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" aria-hidden="true" />
              <p className="leading-relaxed">
                <strong className="text-[#F8FAFC] font-medium">Inspection boundary:</strong>{' '}
                Findings reflect externally observable pages, links, browser errors, HTTP
                responses, load timings, and configured same-origin assertions. SilentGuard does
                not modify customer source code.
              </p>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl sg-obsidian-card p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
                Findings by Severity
              </h2>
              {dataMode === 'demo' && <DemoDataBadge />}
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="name"
                    stroke="#94A3B8"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    stroke="#94A3B8"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                    contentStyle={{
                      backgroundColor: '#11131A',
                      border: '1px solid rgba(255,255,255,0.12)',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#F8FAFC',
                    }}
                  />
                  <Bar
                    dataKey="count"
                    name="Findings"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={38}
                    isAnimationActive={false}
                  >
                    {chartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div
              role="tablist"
              aria-label="Filter findings by severity"
              className="flex flex-wrap items-center gap-1 rounded-lg border border-white/[0.08] bg-[#11131A] p-1"
            >
              {SEVERITY_TABS.map((tab) => {
                const count = tab.id === 'all' ? issues.length : counts[tab.id];
                const active = severityFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSeverityFilter(tab.id)}
                    className={`sg-press rounded-md px-3 py-2 text-xs font-medium whitespace-nowrap ${
                      active
                        ? 'bg-blue-600 text-[#F8FAFC]'
                        : 'text-[#94A3B8] hover:bg-[#171A24] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {tab.label}{' '}
                    <span className="font-mono tabular-nums opacity-75">({count})</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by issue status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as IssueStatus | 'all')}
                className="sg-surface-hover rounded-md border border-white/[0.1] bg-[#11131A] px-3 py-2 text-xs text-[#F8FAFC] hover:border-white/[0.18] focus:border-blue-500 focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value={IssueStatus.New}>New</option>
                <option value={IssueStatus.Persistent}>Persistent</option>
                <option value={IssueStatus.Resolved}>Resolved</option>
              </select>

              <select
                aria-label="Filter by confidence"
                value={confidenceFilter}
                onChange={(e) => setConfidenceFilter(e.target.value as IssueConfidence | 'all')}
                className="sg-surface-hover rounded-md border border-white/[0.1] bg-[#11131A] px-3 py-2 text-xs text-[#F8FAFC] hover:border-white/[0.18] focus:border-blue-500 focus:outline-none"
              >
                <option value="all">All Confidence</option>
                <option value={IssueConfidence.High}>High Confidence</option>
                <option value={IssueConfidence.Medium}>Medium Confidence</option>
                <option value={IssueConfidence.Low}>Low Confidence</option>
              </select>

              <div className="relative w-full sm:w-56">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#94A3B8]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search URL or issue..."
                  aria-label="Search detected issues"
                  className="sg-surface-hover w-full rounded-md border border-white/[0.1] bg-[#090A0F] pl-9 pr-3 py-2 text-xs text-[#F8FAFC] placeholder:text-slate-500 hover:border-white/[0.18] focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="min-h-[260px]">
            {showInitialLoading || !hasLoadedForScan ? (
              <div className="min-h-[260px] flex items-center justify-center rounded-xl sg-obsidian-card p-10 text-center text-sm text-[#94A3B8]">
                Loading scan issues...
              </div>
            ) : filteredIssues.length === 0 ? (
              <div className="min-h-[260px] flex flex-col items-center justify-center rounded-xl sg-obsidian-card p-10 text-center space-y-3">
                <p className="text-sm text-slate-300">
                  {issues.length === 0
                    ? 'No issues were detected in this scan.'
                    : 'No findings match the current filter criteria.'}
                </p>
                {issues.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSeverityFilter('all');
                      setStatusFilter('all');
                      setConfidenceFilter('all');
                      setSearchQuery('');
                    }}
                    className="sg-press text-xs font-medium text-blue-400 hover:text-blue-300"
                  >
                    Reset filters
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {filteredIssues.map((issue, idx) => {
                  const isExpanded = activeExpandedId === issue.id;
                  return (
                    <SpotlightCard
                      key={issue.id}
                      as="article"
                      style={{ '--sg-index': idx } as React.CSSProperties}
                      className="sg-list-item-enter"
                    >
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => setExpandedIssueId(isExpanded ? '' : issue.id)}
                        className="sg-press w-full p-6 text-left flex items-start justify-between gap-4 hover:bg-[#171A24]/60"
                      >
                        <div className="space-y-2 min-w-0">
                          <div className="flex flex-wrap items-center gap-3 text-xs text-[#94A3B8]">
                            <SeverityLabel severity={issue.severity} />
                            <span aria-hidden="true">·</span>
                            <ConfidenceLabel confidence={issue.confidence} />
                            <span aria-hidden="true">·</span>
                            <IssueStatusLabel status={issue.status} />
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-slate-300 truncate max-w-md">
                              {issue.pageUrl}
                            </span>
                          </div>
                          <h3 className="font-display text-base font-semibold text-[#F8FAFC] leading-snug">
                            {issue.title}
                          </h3>
                        </div>

                        <span className="mt-1 text-[#94A3B8] shrink-0" aria-hidden="true">
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </span>
                      </button>

                      {isExpanded && (
                        <div className="sg-panel-enter border-t border-white/[0.08] p-6 space-y-6 bg-[#0D0F16]">
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[#94A3B8] tabular-nums">
                              <span>Category: {issue.category}</span>
                              <span>·</span>
                              <span>Observed: {formatTimestamp(issue.observedAt)}</span>
                            </div>
                            <p className="text-sm leading-relaxed text-slate-300">
                              {issue.description}
                            </p>
                          </div>

                          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                            <div className="lg:col-span-6 space-y-4">
                              <div>
                                <h4 className="text-xs font-semibold text-slate-200 mb-2">
                                  Captured Evidence
                                </h4>
                                <ul className="rounded-lg border border-white/[0.08] bg-[#090A0F] p-4 space-y-3 font-mono text-xs text-slate-300">
                                  {issue.evidence.map((ev, evIdx) => (
                                    <li
                                      key={`${ev.type}-${ev.timestamp}-${evIdx}`}
                                      className="space-y-1 border-b last:border-b-0 border-white/[0.06] pb-3 last:pb-0"
                                    >
                                      <div className="text-[11px] text-[#94A3B8] tabular-nums">
                                        [{ev.type}] {formatTimestamp(ev.timestamp)}
                                        {ev.httpStatus !== undefined ? ` · HTTP ${ev.httpStatus}` : ''}
                                      </div>
                                      <div className="leading-relaxed text-slate-200">{ev.message}</div>
                                      {ev.selector && (
                                        <div className="text-[11px] text-slate-400">
                                          selector: {ev.selector}
                                        </div>
                                      )}
                                      {(ev.expected || ev.observed) && (
                                        <div className="text-[11px] flex flex-wrap gap-3 pt-0.5">
                                          {ev.expected && (
                                            <span className="text-emerald-400">
                                              expected: {ev.expected}
                                            </span>
                                          )}
                                          {ev.observed && (
                                            <span className="text-red-400">
                                              observed: {ev.observed}
                                            </span>
                                          )}
                                        </div>
                                      )}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            </div>

                            <div className="lg:col-span-6 space-y-4">
                              {issue.diagnostic && (
                                <div className="rounded-lg border border-blue-500/25 bg-blue-950/15 p-4 space-y-1.5">
                                  <h4 className="text-xs font-semibold text-blue-300">
                                    Diagnostic Explanation
                                  </h4>
                                  <p className="text-sm leading-relaxed text-slate-200">
                                    {issue.diagnostic}
                                  </p>
                                </div>
                              )}

                              <div>
                                <h4 className="text-xs font-semibold text-slate-200 mb-2">
                                  Suggested Investigation
                                </h4>
                                <p className="text-sm leading-relaxed text-slate-300">
                                  {issue.suggestedInvestigation}
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </SpotlightCard>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </WorkspaceLayout>
  );
}
