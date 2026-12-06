import { useMemo, useState } from 'react';
import { ArrowRight, Play, Plus, Search } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { WorkspaceLayout } from '../components/WorkspaceLayout';
import { DemoDataBadge, ScanStatusLabel } from '../components/SeverityLabel';
import {
  computeDashboardStats,
  filterProjects,
  formatDurationMs,
  formatRelativeTime,
  getScanTotalIssues,
} from '../utils/filtering';
import { ScanStatus } from '../types/silentguard';

export function DashboardPage() {
  const {
    projects,
    scans,
    loadingData,
    dataMode,
    navigate,
    startScanForProject,
    getScansForProject,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedScanProjectId, setSelectedScanProjectId] = useState<string>(
    projects[0]?.id ?? ''
  );

  const projectNameById = useMemo(
    () => new Map(projects.map((p) => [p.id, p.name])),
    [projects]
  );

  const stats = useMemo(() => computeDashboardStats(projects, scans), [projects, scans]);
  const filteredProjects = useMemo(
    () => filterProjects(projects, searchQuery),
    [projects, searchQuery]
  );

  const recentScans = useMemo(
    () =>
      [...scans]
        .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
        .slice(0, 6),
    [scans]
  );

  const chartSeries = useMemo(() => {
    const completed = scans
      .filter((s) => s.status === ScanStatus.Completed && s.summary !== null)
      .sort(
        (a, b) =>
          new Date(a.completedAt ?? a.startedAt).getTime() -
          new Date(b.completedAt ?? b.startedAt).getTime()
      )
      .slice(-10);

    return completed.map((scan, idx) => {
      const dt = new Date(scan.completedAt ?? scan.startedAt);
      const label = Number.isNaN(dt.getTime())
        ? `Scan ${idx + 1}`
        : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      return {
        label: `${label} (#${idx + 1})`,
        healthScore: scan.summary?.healthScore ?? null,
        issues: getScanTotalIssues(scan.summary),
      };
    });
  }, [scans]);

  const hasAnyHealthScoreInChart = chartSeries.some((pt) => pt.healthScore !== null);

  const effectiveScanProject =
    projects.find((p) => p.id === selectedScanProjectId) ?? projects[0];

  const handleQuickStartScan = () => {
    if (!effectiveScanProject) {
      navigate({ page: 'add-website' });
      return;
    }
    void startScanForProject(effectiveScanProject);
  };

  return (
    <WorkspaceLayout
      breadcrumbs={['SilentGuard', 'Dashboard']}
      primaryAction={
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate({ page: 'add-website' })}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2D3748] bg-[#11151D] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-[#161B26] hover:text-white transition-colors whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Website
          </button>
          <button
            type="button"
            onClick={handleQuickStartScan}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition-colors whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            Start New Scan
          </button>
        </div>
      }
    >
      <div className="space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                Reliability Overview
              </h1>
              {dataMode === 'demo' && <DemoDataBadge />}
            </div>
            <p className="mt-1 text-sm text-slate-400">
              Run on-demand scans against deployed websites, review silent-failure assertions, and compare releases.
            </p>
          </div>

          {projects.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5">
              <label htmlFor="quick-scan-select" className="text-xs text-slate-400 whitespace-nowrap">
                Scan target:
              </label>
              <select
                id="quick-scan-select"
                value={effectiveScanProject?.id ?? ''}
                onChange={(e) => setSelectedScanProjectId(e.target.value)}
                className="rounded-md border border-[#2D3748] bg-[#11151D] px-3 py-1.5 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleQuickStartScan}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#161B26] border border-[#2D3748] px-3 py-1.5 text-xs font-medium text-blue-400 hover:text-white hover:border-blue-500/60 transition-colors whitespace-nowrap"
              >
                <Play className="h-3 w-3" aria-hidden="true" />
                Run Scan
              </button>
            </div>
          )}
        </div>

        <section aria-label="Key metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[#1F2735] bg-[#11151D] p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-400">Registered Websites</p>
              {dataMode === 'demo' && <DemoDataBadge />}
            </div>
            <p
              data-testid="metric-total-apps"
              className="mt-2 font-mono text-3xl font-semibold text-white tabular-nums"
            >
              {loadingData ? '—' : stats.totalApplications}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              Public HTTP/HTTPS targets
            </p>
          </div>

          <div className="rounded-xl border border-[#1F2735] bg-[#11151D] p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-400">Total Scans Recorded</p>
              {dataMode === 'demo' && <DemoDataBadge />}
            </div>
            <p
              data-testid="metric-total-scans"
              className="mt-2 font-mono text-3xl font-semibold text-white tabular-nums"
            >
              {loadingData ? '—' : stats.totalScans}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              Baseline &amp; follow-up inspections
            </p>
          </div>

          <div className="rounded-xl border border-[#1F2735] bg-[#11151D] p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-400">Latest Open Issues</p>
              {dataMode === 'demo' && <DemoDataBadge />}
            </div>
            <p
              data-testid="metric-total-issues"
              className="mt-2 font-mono text-3xl font-semibold text-amber-400 tabular-nums"
            >
              {loadingData ? '—' : stats.totalIssuesDetected}
            </p>
            <p className="mt-1.5 font-mono text-xs text-slate-500 tabular-nums">
              {stats.highIssues} high · {stats.mediumIssues} med · {stats.lowIssues} low
            </p>
          </div>

          <div className="rounded-xl border border-[#1F2735] bg-[#11151D] p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-400">Critical Issues</p>
              {dataMode === 'demo' && <DemoDataBadge />}
            </div>
            <p
              data-testid="metric-critical-issues"
              className={`mt-2 font-mono text-3xl font-semibold tabular-nums ${
                stats.criticalIssues > 0 ? 'text-red-400' : 'text-emerald-400'
              }`}
            >
              {loadingData ? '—' : stats.criticalIssues}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              {stats.averageHealthScore !== null
                ? `Mean health score: ${stats.averageHealthScore}%`
                : `${stats.criticalIssues}C / ${stats.highIssues}H / ${stats.mediumIssues}M / ${stats.lowIssues}L`}
            </p>
          </div>
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl border border-[#1F2735] bg-[#11151D] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-base font-semibold text-white">
                    Scan Activity &amp; Health Trend
                  </h2>
                  {dataMode === 'demo' && <DemoDataBadge />}
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Completed inspections plotted chronologically across registered websites
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-400">
                {hasAnyHealthScoreInChart && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-xs bg-blue-500" aria-hidden="true" />
                    Health Score
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-xs bg-amber-400" aria-hidden="true" />
                  Issues Flagged
                </span>
              </div>
            </div>

            {chartSeries.length === 0 ? (
              <div className="flex h-60 items-center justify-center text-sm text-slate-500">
                No completed scan data available yet.
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartSeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="sgHealthFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#1F2735" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="label"
                      stroke="#64748B"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke="#64748B"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      domain={hasAnyHealthScoreInChart ? [0, 100] : ['auto', 'auto']}
                      allowDecimals={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0E1118',
                        border: '1px solid #2D3748',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#E6EAF2',
                      }}
                    />
                    {hasAnyHealthScoreInChart && (
                      <Area
                        type="monotone"
                        dataKey="healthScore"
                        name="Health Score (%)"
                        stroke="#3B82F6"
                        strokeWidth={2}
                        fill="url(#sgHealthFill)"
                        connectNulls
                        isAnimationActive={false}
                      />
                    )}
                    <Area
                      type="monotone"
                      dataKey="issues"
                      name="Issues Flagged"
                      stroke="#F59E0B"
                      strokeWidth={1.75}
                      fill="transparent"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-xl border border-[#1F2735] bg-[#11151D] p-6 flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-semibold text-white">
                  Website Health Overview
                </h2>
                {dataMode === 'demo' && <DemoDataBadge />}
              </div>
              <button
                type="button"
                onClick={() => navigate({ page: 'history' })}
                className="text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
              >
                Compare scans
              </button>
            </div>

            {projects.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-10 text-center">
                <p className="text-sm text-slate-400">No websites registered yet.</p>
                <button
                  type="button"
                  onClick={() => navigate({ page: 'add-website' })}
                  className="mt-4 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500"
                >
                  Register First Website
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#1F2735]">
                {projects.slice(0, 5).map((project) => {
                  const projectScans = getScansForProject(project.id);
                  const latestScan = projectScans[0];
                  const summary = latestScan?.summary ?? null;
                  const score = project.latestScan?.healthScore ?? summary?.healthScore ?? null;
                  const barColor =
                    score === null
                      ? 'bg-slate-600'
                      : score >= 88
                        ? 'bg-emerald-500'
                        : score >= 75
                          ? 'bg-amber-500'
                          : 'bg-red-500';
                  const openCount = summary ? getScanTotalIssues(summary) : null;

                  return (
                    <button
                      key={project.id}
                      type="button"
                      onClick={() =>
                        navigate({ page: 'project-details', projectId: project.id })
                      }
                      className="w-full py-3.5 text-left hover:bg-[#161B26]/60 transition-colors rounded-md px-2 -mx-2"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-medium text-white truncate">
                          {project.name}
                        </span>
                        <span className="font-mono text-xs text-slate-200 tabular-nums shrink-0">
                          {score !== null
                            ? `${score}%`
                            : summary
                              ? `${summary.critical}C / ${summary.high}H / ${summary.medium}M / ${summary.low}L`
                              : 'Unscanned'}
                        </span>
                      </div>
                      {score !== null && (
                        <div className="mt-2 h-1.5 w-full rounded-full bg-[#1C2333] overflow-hidden">
                          <div
                            className={`h-full ${barColor} transition-all`}
                            style={{ width: `${score}%` }}
                          />
                        </div>
                      )}
                      <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
                        {project.latestScan ? (
                          <ScanStatusLabel status={project.latestScan.status} />
                        ) : (
                          <span className="text-slate-500">Awaiting first scan</span>
                        )}
                        <span className="font-mono tabular-nums">
                          {openCount !== null ? `${openCount} issues · ` : ''}
                          {formatRelativeTime(project.latestScan?.completedAt ?? latestScan?.startedAt ?? null)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-[#1F2735] bg-[#11151D] overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-[#1F2735] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Registered Websites
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Select any website to configure assertions, view preview, inspect scan history, or run a scan.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter websites..."
                aria-label="Filter registered websites"
                className="w-full rounded-md border border-[#2D3748] bg-[#0B0D12] pl-9 pr-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {filteredProjects.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              {projects.length === 0
                ? 'No registered websites found. Add your first HTTP/HTTPS URL to run an inspection.'
                : `No websites match "${searchQuery}".`}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#1F2735] text-xs text-slate-400">
                  <tr>
                    <th className="py-3 pl-6 pr-4 font-medium">Website</th>
                    <th className="py-3 px-4 font-medium text-right">Assertions</th>
                    <th className="py-3 px-4 font-medium">Latest Scan</th>
                    <th className="py-3 px-4 font-medium text-right">Health / Severity</th>
                    <th className="py-3 px-4 font-medium text-right">Last Completed</th>
                    <th className="py-3 pl-4 pr-6 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1F2735]">
                  {filteredProjects.map((project) => {
                    const latestScan = getScansForProject(project.id)[0];
                    const summary = latestScan?.summary ?? null;
                    const score = project.latestScan?.healthScore ?? summary?.healthScore ?? null;
                    return (
                      <tr
                        key={project.id}
                        className="hover:bg-[#161B26]/60 transition-colors"
                      >
                        <td className="py-3.5 pl-6 pr-4">
                          <button
                            type="button"
                            onClick={() =>
                              navigate({ page: 'project-details', projectId: project.id })
                            }
                            className="text-left group"
                          >
                            <div className="font-medium text-white group-hover:text-blue-400 transition-colors">
                              {project.name}
                            </div>
                            <div className="font-mono text-xs text-slate-500 truncate max-w-xs">
                              {project.url}
                            </div>
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-300 tabular-nums">
                          {project.checksCount}
                        </td>
                        <td className="py-3.5 px-4">
                          {project.latestScan ? (
                            <ScanStatusLabel status={project.latestScan.status} />
                          ) : (
                            <span className="text-xs text-slate-500">Unscanned</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                          {score !== null ? (
                            <span className="text-slate-200">{score}%</span>
                          ) : summary ? (
                            <span className="text-slate-300">
                              <span className="text-red-400">{summary.critical}C</span>{' '}
                              <span className="text-orange-400">{summary.high}H</span>{' '}
                              <span className="text-amber-400">{summary.medium}M</span>{' '}
                              <span className="text-sky-400">{summary.low}L</span>
                            </span>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
                          {formatRelativeTime(project.latestScan?.completedAt ?? null)}
                        </td>
                        <td className="py-3.5 pl-4 pr-6 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => void startScanForProject(project)}
                              className="text-xs font-medium text-blue-400 hover:text-blue-300"
                            >
                              Scan
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                navigate({ page: 'project-details', projectId: project.id })
                              }
                              className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white"
                            >
                              Inspect
                              <ArrowRight className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-[#1F2735] bg-[#11151D] overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-[#1F2735] flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Recent Scan Activity
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Jump directly into scan progress, findings, or the diagnostic report.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate({ page: 'history' })}
              className="text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
            >
              View full history
            </button>
          </div>

          {recentScans.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              No scans recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-[#1F2735]">
              {recentScans.map((scan) => {
                const isActive =
                  scan.status === ScanStatus.Queued || scan.status === ScanStatus.Running;
                const projectName = projectNameById.get(scan.projectId) ?? scan.targetUrl;
                const summary = scan.summary;
                return (
                  <div
                    key={scan.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#161B26]/50 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-medium text-white">{projectName}</span>
                        <span className="text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-xs text-slate-400">{scan.id}</span>
                        <span className="text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-xs text-slate-400 capitalize">
                          {scan.scanKind.replace('_', ' ')}
                        </span>
                        <span className="text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <ScanStatusLabel status={scan.status} />
                      </div>
                      <p className="mt-1 text-xs text-slate-400 line-clamp-1">
                        {scan.status === ScanStatus.Failed
                          ? (scan.error?.message ?? 'Scan failed.')
                          : scan.progress.message}
                      </p>
                    </div>

                    <div className="flex items-center gap-4 shrink-0 text-xs">
                      <span className="font-mono tabular-nums text-slate-300">
                        {summary
                          ? summary.healthScore !== null
                            ? `${summary.healthScore}% health`
                            : `${summary.critical}C / ${summary.high}H / ${summary.medium}M / ${summary.low}L`
                          : formatDurationMs(null)}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {formatRelativeTime(scan.startedAt)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            isActive || scan.status === ScanStatus.Failed || scan.status === ScanStatus.Cancelled
                              ? { page: 'scan-progress', scanId: scan.id }
                              : { page: 'scan-results', scanId: scan.id }
                          )
                        }
                        className="font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
                      >
                        {isActive ? 'View Progress' : scan.status === ScanStatus.Completed ? 'Results' : 'Details'}
                      </button>
                      {scan.status === ScanStatus.Completed && (
                        <button
                          type="button"
                          onClick={() =>
                            navigate({ page: 'diagnostic-report', scanId: scan.id })
                          }
                          className="font-medium text-slate-300 hover:text-white whitespace-nowrap"
                        >
                          Report
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </WorkspaceLayout>
  );
}
