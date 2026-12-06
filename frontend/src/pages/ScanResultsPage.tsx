import { useEffect, useMemo, useState } from 'react';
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
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate({ page: 'history', projectId: scan.projectId })}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2D3748] bg-[#11151D] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-[#161B26] hover:text-white transition-colors whitespace-nowrap"
          >
            <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
            Compare Releases
          </button>
          <button
            type="button"
            onClick={() => navigate({ page: 'diagnostic-report', scanId: scan.id })}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition-colors whitespace-nowrap"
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
            <p className="font-mono text-xs text-slate-400">
              {scan.targetUrl} · {scan.id} · {formatTimestamp(scan.startedAt)}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                {displayName} — Scan Results
              </h1>
              {dataMode === 'demo' && <DemoDataBadge />}
            </div>
            <p className="mt-1.5 text-sm text-slate-300 max-w-3xl leading-relaxed">
              {scan.progress.message}
            </p>
          </div>
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-[#1F2735] bg-[#11151D] p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-400">
                  {summary.healthScore !== null ? 'Health Score' : 'Severity Breakdown'}
                </p>
                {dataMode === 'demo' && <DemoDataBadge />}
              </div>
              {summary.healthScore !== null ? (
                <>
                  <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
                    {summary.healthScore}%
                  </p>
                  <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
                    {summary.critical}C / {summary.high}H / {summary.medium}M / {summary.low}L
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-2 font-mono text-lg font-bold text-white tabular-nums">
                    <span className="text-red-400">{summary.critical}C</span>{' '}
                    <span className="text-orange-400">{summary.high}H</span>{' '}
                    <span className="text-amber-400">{summary.medium}M</span>{' '}
                    <span className="text-sky-400">{summary.low}L</span>
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Health score not emitted for this scan
                  </p>
                </>
              )}
            </div>

            <div className="rounded-xl border border-[#1F2735] bg-[#11151D] p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-400">Critical &amp; High Issues</p>
                {dataMode === 'demo' && <DemoDataBadge />}
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-red-400 tabular-nums">
                {summary.critical + summary.high}
              </p>
              <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
                {summary.critical} critical · {summary.high} high
              </p>
            </div>

            <div className="rounded-xl border border-[#1F2735] bg-[#11151D] p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-400">Pages &amp; Requests Checked</p>
                {dataMode === 'demo' && <DemoDataBadge />}
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-100 tabular-nums">
                {summary.pagesChecked} pages
              </p>
              <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
                {summary.requestsChecked} network requests inspected
              </p>
            </div>

            <div className="rounded-xl border border-[#1F2735] bg-[#11151D] p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-400">Scan Duration</p>
                {dataMode === 'demo' && <DemoDataBadge />}
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-100 tabular-nums">
                {formatDurationMs(summary.durationMs)}
              </p>
              <p className="mt-1 text-xs text-slate-500 capitalize">
                {scan.scanKind.replace('_', ' ')} scan
              </p>
            </div>

            <div className="sm:col-span-2 rounded-xl border border-[#1F2735] bg-[#0D1017] p-4 flex items-start gap-3 text-xs text-slate-400">
              <Shield className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" aria-hidden="true" />
              <p className="leading-relaxed">
                <strong className="text-slate-200 font-medium">Inspection boundary:</strong>{' '}
                Findings reflect externally observable pages, links, browser errors, HTTP
                responses, load timings, and configured same-origin assertions. SilentGuard does
                not modify customer source code.
              </p>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-[#1F2735] bg-[#11151D] p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="font-display text-sm font-semibold text-white">
                Findings by Severity
              </h2>
              {dataMode === 'demo' && <DemoDataBadge />}
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid stroke="#1F2735" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="name"
                    stroke="#94A3B8"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    stroke="#64748B"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                    contentStyle={{
                      backgroundColor: '#0E1118',
                      border: '1px solid #2D3748',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#E6EAF2',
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
              className="flex flex-wrap items-center gap-1 rounded-lg border border-[#1F2735] bg-[#11151D] p-1"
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
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {tab.label}{' '}
                    <span className="font-mono tabular-nums opacity-75">({count})</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Filter by issue status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as IssueStatus | 'all')}
                className="rounded-md border border-[#2D3748] bg-[#11151D] px-3 py-2 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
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
                className="rounded-md border border-[#2D3748] bg-[#11151D] px-3 py-2 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
              >
                <option value="all">All Confidence</option>
                <option value={IssueConfidence.High}>High Confidence</option>
                <option value={IssueConfidence.Medium}>Medium Confidence</option>
                <option value={IssueConfidence.Low}>Low Confidence</option>
              </select>

              <div className="relative w-full sm:w-56">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search URL or issue..."
                  aria-label="Search detected issues"
                  className="w-full rounded-md border border-[#2D3748] bg-[#0B0D12] pl-9 pr-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="min-h-[260px]">
            {showInitialLoading || !hasLoadedForScan ? (
              <div className="min-h-[260px] flex items-center justify-center rounded-xl border border-[#1F2735] bg-[#11151D] p-10 text-center text-sm text-slate-400">
                Loading scan issues...
              </div>
            ) : filteredIssues.length === 0 ? (
              <div className="min-h-[260px] flex flex-col items-center justify-center rounded-xl border border-[#1F2735] bg-[#11151D] p-10 text-center space-y-3">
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
                    className="text-xs font-medium text-blue-400 hover:text-blue-300"
                  >
                    Reset filters
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {filteredIssues.map((issue) => {
                  const isExpanded = activeExpandedId === issue.id;
                  return (
                    <article
                      key={issue.id}
                      className="rounded-xl border border-[#1F2735] bg-[#11151D] overflow-hidden"
                    >
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => setExpandedIssueId(isExpanded ? '' : issue.id)}
                        className="w-full p-5 sm:p-6 text-left flex items-start justify-between gap-4 hover:bg-[#161B26]/50 transition-colors"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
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
                          <h3 className="font-display text-base font-semibold text-white leading-snug">
                            {issue.title}
                          </h3>
                        </div>

                        <span className="mt-1 text-slate-400 shrink-0" aria-hidden="true">
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </span>
                      </button>

                      {isExpanded && (
                        <div className="border-t border-[#1F2735] p-5 sm:p-6 space-y-6 bg-[#0E121A]">
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-500">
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
                                <ul className="rounded-lg border border-[#1F2735] bg-[#0B0D12] p-4 space-y-3 font-mono text-xs text-slate-300">
                                  {issue.evidence.map((ev, idx) => (
                                    <li
                                      key={`${ev.type}-${ev.timestamp}-${idx}`}
                                      className="space-y-1 border-b last:border-b-0 border-[#1F2735] pb-2.5 last:pb-0"
                                    >
                                      <div className="text-[11px] text-slate-500">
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
                    </article>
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
