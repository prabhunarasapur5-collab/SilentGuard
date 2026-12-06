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
import { SpotlightCard } from '../components/SpotlightCard';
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
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate({ page: 'add-website' })}
            className="sg-press inline-flex items-center gap-2 rounded-md border border-white/[0.1] bg-[#11131A] px-4 py-2 text-xs font-medium text-[#F8FAFC] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:bg-[#171A24] hover:border-white/[0.18] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Website
          </button>
          <button
            type="button"
            onClick={handleQuickStartScan}
            className="sg-press inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-[#F8FAFC] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] hover:bg-blue-500 whitespace-nowrap"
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
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl font-bold tracking-[-0.03em] text-[#F8FAFC]">
                Reliability Overview
              </h1>
              {dataMode === 'demo' && <DemoDataBadge />}
            </div>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Run on-demand scans against deployed websites, review silent-failure assertions, and compare releases.
            </p>
          </div>

          {projects.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="quick-scan-select" className="text-xs text-[#94A3B8] whitespace-nowrap">
                Scan target:
              </label>
              <select
                id="quick-scan-select"
                value={effectiveScanProject?.id ?? ''}
                onChange={(e) => setSelectedScanProjectId(e.target.value)}
                className="sg-surface-hover rounded-md border border-white/[0.1] bg-[#11131A] px-3 py-2 text-xs text-[#F8FAFC] hover:border-white/[0.18] focus:border-blue-500 focus:outline-none"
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
                className="sg-press inline-flex items-center gap-2 rounded-md bg-[#171A24] border border-white/[0.1] px-3 py-2 text-xs font-medium text-blue-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:text-[#F8FAFC] hover:border-blue-500/60 whitespace-nowrap"
              >
                <Play className="h-3 w-3" aria-hidden="true" />
                Run Scan
              </button>
            </div>
          )}
        </div>

        <section aria-label="Key metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <SpotlightCard className="p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#94A3B8]">Registered Websites</p>
              {dataMode === 'demo' && <DemoDataBadge />}
            </div>
            <p
              data-testid="metric-total-apps"
              className="mt-2 font-mono text-3xl font-semibold text-[#F8FAFC] tabular-nums"
            >
              {loadingData ? '—' : stats.totalApplications}
            </p>
            <p className="mt-2 text-xs text-[#94A3B8]">
              Public HTTP/HTTPS targets
            </p>
          </SpotlightCard>

          <SpotlightCard className="p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#94A3B8]">Total Scans Recorded</p>
              {dataMode === 'demo' && <DemoDataBadge />}
            </div>
            <p
              data-testid="metric-total-scans"
              className="mt-2 font-mono text-3xl font-semibold text-[#F8FAFC] tabular-nums"
            >
              {loadingData ? '—' : stats.totalScans}
            </p>
            <p className="mt-2 text-xs text-[#94A3B8]">
              Baseline &amp; follow-up inspections
            </p>
          </SpotlightCard>

          <SpotlightCard className="p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#94A3B8]">Latest Open Issues</p>
              {dataMode === 'demo' && <DemoDataBadge />}
            </div>
            <p
              data-testid="metric-total-issues"
              className="mt-2 font-mono text-3xl font-semibold text-amber-400 tabular-nums"
            >
              {loadingData ? '—' : stats.totalIssuesDetected}
            </p>
            <p className="mt-2 font-mono text-xs text-[#94A3B8] tabular-nums">
              {stats.highIssues} high · {stats.mediumIssues} med · {stats.lowIssues} low
            </p>
          </SpotlightCard>

          <SpotlightCard className="p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#94A3B8]">Critical Issues</p>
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
            <p className="mt-2 font-mono text-xs text-[#94A3B8] tabular-nums">
              {stats.averageHealthScore !== null
                ? `Mean health score: ${stats.averageHealthScore}%`
                : `${stats.criticalIssues}C / ${stats.highIssues}H / ${stats.mediumIssues}M / ${stats.lowIssues}L`}
            </p>
          </SpotlightCard>
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl sg-obsidian-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                    Scan Activity &amp; Health Trend
                  </h2>
                  {dataMode === 'demo' && <DemoDataBadge />}
                </div>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  Completed inspections plotted chronologically across registered websites
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-[#94A3B8]">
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
              <div className="flex h-60 items-center justify-center text-sm text-[#94A3B8]">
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
                    <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="label"
                      stroke="#94A3B8"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke="#94A3B8"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      domain={hasAnyHealthScoreInChart ? [0, 100] : ['auto', 'auto']}
                      allowDecimals={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#11131A',
                        border: '1px solid rgba(255,255,255,0.12)',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#F8FAFC',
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

          <div className="lg:col-span-5 rounded-xl sg-obsidian-card p-6 flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                  Website Health Overview
                </h2>
                {dataMode === 'demo' && <DemoDataBadge />}
              </div>
              <button
                type="button"
                onClick={() => navigate({ page: 'history' })}
                className="sg-press text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
              >
                Compare scans
              </button>
            </div>

            {projects.length === 0 ? (
              <div className="flex-1 min-h-[240px] flex flex-col items-center justify-center py-8 text-center">
                <p className="text-sm text-[#94A3B8]">No websites registered yet.</p>
                <button
                  type="button"
                  onClick={() => navigate({ page: 'add-website' })}
                  className="sg-press mt-4 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-[#F8FAFC] hover:bg-blue-500"
                >
                  Register First Website
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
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
                    <SpotlightCard
                      key={project.id}
                      as="button"
                      type="button"
                      pressable
                      onClick={() =>
                        navigate({ page: 'project-details', projectId: project.id })
                      }
                      className="w-full rounded-lg p-3.5 text-left"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-medium text-[#F8FAFC] truncate">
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
                            className={`h-full ${barColor} transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]`}
                            style={{ width: `${score}%` }}
                          />
                        </div>
                      )}
                      <div className="mt-2 flex items-center justify-between text-xs text-[#94A3B8]">
                        {project.latestScan ? (
                          <ScanStatusLabel status={project.latestScan.status} />
                        ) : (
                          <span className="text-[#94A3B8]">Awaiting first scan</span>
                        )}
                        <span className="font-mono tabular-nums">
                          {openCount !== null ? `${openCount} issues · ` : ''}
                          {formatRelativeTime(project.latestScan?.completedAt ?? latestScan?.startedAt ?? null)}
                        </span>
                      </div>
                    </SpotlightCard>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section className="rounded-xl sg-obsidian-card overflow-hidden">
          <div className="p-6 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                Registered Websites
              </h2>
              <p className="text-xs text-[#94A3B8] mt-1">
                Select any website to configure assertions, view preview, inspect scan history, or run a scan.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#94A3B8]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter websites..."
                aria-label="Filter registered websites"
                className="sg-surface-hover w-full rounded-md border border-white/[0.1] bg-[#090A0F] pl-9 pr-3 py-2 text-xs text-[#F8FAFC] placeholder:text-slate-500 hover:border-white/[0.18] focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="min-h-[220px]">
            {filteredProjects.length === 0 ? (
              <div className="min-h-[220px] flex items-center justify-center p-8 text-center text-sm text-[#94A3B8]">
                {projects.length === 0
                  ? 'No registered websites found. Add your first HTTP/HTTPS URL to run an inspection.'
                  : `No websites match "${searchQuery}".`}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/[0.08] text-xs text-[#94A3B8]">
                    <tr>
                      <th className="py-3 pl-6 pr-4 font-medium">Website</th>
                      <th className="py-3 px-4 font-medium text-right">Assertions</th>
                      <th className="py-3 px-4 font-medium">Latest Scan</th>
                      <th className="py-3 px-4 font-medium text-right">Health / Severity</th>
                      <th className="py-3 px-4 font-medium text-right">Last Completed</th>
                      <th className="py-3 pl-4 pr-6 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {filteredProjects.map((project) => {
                      const latestScan = getScansForProject(project.id)[0];
                      const summary = latestScan?.summary ?? null;
                      const score = project.latestScan?.healthScore ?? summary?.healthScore ?? null;
                      return (
                        <tr
                          key={project.id}
                          className="sg-surface-hover hover:bg-[#171A24]"
                        >
                          <td className="py-4 pl-6 pr-4">
                            <button
                              type="button"
                              onClick={() =>
                                navigate({ page: 'project-details', projectId: project.id })
                              }
                              className="sg-press text-left group rounded"
                            >
                              <div className="font-medium text-[#F8FAFC] group-hover:text-blue-400 sg-surface-hover">
                                {project.name}
                              </div>
                              <div className="font-mono text-xs text-[#94A3B8] truncate max-w-xs">
                                {project.url}
                              </div>
                            </button>
                          </td>
                          <td className="py-4 px-4 text-right font-mono text-xs text-slate-300 tabular-nums">
                            {project.checksCount}
                          </td>
                          <td className="py-4 px-4">
                            {project.latestScan ? (
                              <ScanStatusLabel status={project.latestScan.status} />
                            ) : (
                              <span className="text-xs text-[#94A3B8]">Unscanned</span>
                            )}
                          </td>
                          <td className="py-4 px-4 text-right font-mono text-xs tabular-nums">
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
                              <span className="text-[#94A3B8]">—</span>
                            )}
                          </td>
                          <td className="py-4 px-4 text-right font-mono text-xs text-[#94A3B8] tabular-nums whitespace-nowrap">
                            {formatRelativeTime(project.latestScan?.completedAt ?? null)}
                          </td>
                          <td className="py-4 pl-4 pr-6 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => void startScanForProject(project)}
                                className="sg-press text-xs font-medium text-blue-400 hover:text-blue-300"
                              >
                                Scan
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  navigate({ page: 'project-details', projectId: project.id })
                                }
                                className="sg-press inline-flex items-center gap-1 text-xs text-slate-300 hover:text-[#F8FAFC]"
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
          </div>
        </section>

        <section className="rounded-xl sg-obsidian-card overflow-hidden">
          <div className="p-6 border-b border-white/[0.08] flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                Recent Scan Activity
              </h2>
              <p className="text-xs text-[#94A3B8] mt-1">
                Jump directly into scan progress, findings, or the diagnostic report.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate({ page: 'history' })}
              className="sg-press text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
            >
              View full history
            </button>
          </div>

          {recentScans.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#94A3B8]">
              No scans recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {recentScans.map((scan) => {
                const isActive =
                  scan.status === ScanStatus.Queued || scan.status === ScanStatus.Running;
                const projectName = projectNameById.get(scan.projectId) ?? scan.targetUrl;
                const summary = scan.summary;
                return (
                  <div
                    key={scan.id}
                    className="sg-surface-hover px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#171A24]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-medium text-[#F8FAFC]">{projectName}</span>
                        <span className="text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-xs text-[#94A3B8] tabular-nums">{scan.id}</span>
                        <span className="text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-xs text-[#94A3B8] capitalize">
                          {scan.scanKind.replace('_', ' ')}
                        </span>
                        <span className="text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <ScanStatusLabel status={scan.status} />
                      </div>
                      <p className="mt-1 text-xs text-[#94A3B8] line-clamp-1">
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
                      <span className="font-mono tabular-nums text-[#94A3B8]">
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
                        className="sg-press font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
                      >
                        {isActive ? 'View Progress' : scan.status === ScanStatus.Completed ? 'Results' : 'Details'}
                      </button>
                      {scan.status === ScanStatus.Completed && (
                        <button
                          type="button"
                          onClick={() =>
                            navigate({ page: 'diagnostic-report', scanId: scan.id })
                          }
                          className="sg-press font-medium text-slate-300 hover:text-[#F8FAFC] whitespace-nowrap"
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
