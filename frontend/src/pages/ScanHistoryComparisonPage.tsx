import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  HelpCircle,
  Minus,
  PlusCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { WorkspaceLayout } from '../components/WorkspaceLayout';
import { DemoDataBadge, SeverityLabel } from '../components/SeverityLabel';
import { deriveComparisonVerdict } from '../utils/comparison';
import {
  formatDurationMs,
  formatTimestamp,
  getScanTotalIssues,
} from '../utils/filtering';
import { ScanComparison, ScanStatus } from '../types/silentguard';

interface ScanHistoryComparisonPageProps {
  initialProjectId?: string;
}

const VERDICT_META = {
  regression_detected: {
    label: 'Regression detected in target release',
    textClass: 'text-red-400',
  },
  improved: {
    label: 'Reliability improved in target release',
    textClass: 'text-emerald-400',
  },
  mixed_changes: {
    label: 'Mixed changes: new issues and fixes both present',
    textClass: 'text-amber-400',
  },
  stable: {
    label: 'No net reliability drift detected',
    textClass: 'text-slate-300',
  },
};

export function ScanHistoryComparisonPage({
  initialProjectId,
}: ScanHistoryComparisonPageProps) {
  const { dataMode, projects, getScansForProject, loadScanComparison, navigate } = useApp();

  const defaultProjectId = useMemo(() => {
    if (initialProjectId) return initialProjectId;
    const comparable = projects.find(
      (p) =>
        getScansForProject(p.id).filter(
          (s) => s.status === ScanStatus.Completed && s.summary !== null
        ).length >= 2
    );
    return comparable?.id ?? projects[0]?.id ?? '';
  }, [initialProjectId, projects, getScansForProject]);

  const [selectedProjectId, setSelectedProjectId] = useState<string>(defaultProjectId);

  const effectiveProjectId = projects.some((p) => p.id === selectedProjectId)
    ? selectedProjectId
    : defaultProjectId;

  const completedScans = useMemo(
    () =>
      getScansForProject(effectiveProjectId).filter(
        (s) => s.status === ScanStatus.Completed && s.summary !== null
      ),
    [effectiveProjectId, getScansForProject]
  );

  const [baselineScanId, setBaselineScanId] = useState<string>('');
  const [targetScanId, setTargetScanId] = useState<string>('');
  const [comparison, setComparison] = useState<ScanComparison | null>(null);
  const [loadingComparison, setLoadingComparison] = useState(false);

  const effectiveTarget =
    completedScans.find((s) => s.id === targetScanId) ?? completedScans[0];
  const effectiveBaseline =
    completedScans.find((s) => s.id === baselineScanId && s.id !== effectiveTarget?.id) ??
    completedScans[1] ??
    completedScans[0];

  useEffect(() => {
    if (!effectiveBaseline || !effectiveTarget || effectiveBaseline.id === effectiveTarget.id) {
      setComparison(null);
      setLoadingComparison(false);
      return;
    }

    let cancelled = false;
    setLoadingComparison(true);
    void loadScanComparison(effectiveTarget.id, effectiveBaseline.id).then((loaded) => {
      if (!cancelled) {
        setComparison(loaded);
        setLoadingComparison(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [effectiveBaseline, effectiveTarget, loadScanComparison]);

  const handleProjectChange = (nextProjectId: string) => {
    setSelectedProjectId(nextProjectId);
    setBaselineScanId('');
    setTargetScanId('');
  };

  const verdict = comparison ? deriveComparisonVerdict(comparison) : null;
  const loadTime = comparison?.performance.loadTimeMs ?? null;

  return (
    <WorkspaceLayout breadcrumbs={['SilentGuard', 'Scan History & Comparison']}>
      <div className="space-y-8">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold tracking-[-0.03em] text-[#F8FAFC]">
              Scan History &amp; Release Comparison
            </h1>
            {dataMode === 'demo' && <DemoDataBadge />}
          </div>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Compare any two completed scans to see newly detected issues, resolved bugs, persistent
            findings, and page load duration changes.
          </p>
        </div>

        <section className="rounded-xl sg-obsidian-card p-5 sm:p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="compare-project-select" className="block text-xs font-medium text-slate-300">
              Website
            </label>
            <select
              id="compare-project-select"
              value={effectiveProjectId}
              onChange={(e) => handleProjectChange(e.target.value)}
              className="sg-surface-hover w-full rounded-md border border-[#2D3748] bg-[#0B0D12] px-3 py-2 text-xs text-white hover:border-slate-500 focus:border-blue-500 focus:outline-none"
            >
              {projects.length === 0 ? (
                <option value="">No websites available</option>
              ) : (
                projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="compare-baseline-select" className="block text-xs font-medium text-slate-300">
              Baseline Scan (Before)
            </label>
            <select
              id="compare-baseline-select"
              value={effectiveBaseline?.id ?? ''}
              onChange={(e) => setBaselineScanId(e.target.value)}
              disabled={completedScans.length < 2}
              className="sg-surface-hover w-full rounded-md border border-[#2D3748] bg-[#0B0D12] px-3 py-2 font-mono text-xs text-white tabular-nums hover:border-slate-500 focus:border-blue-500 focus:outline-none disabled:opacity-50"
            >
              {completedScans.map((scan) => (
                <option key={scan.id} value={scan.id}>
                  {scan.id} · {formatTimestamp(scan.startedAt)}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="compare-target-select" className="block text-xs font-medium text-slate-300">
              Current Scan (After)
            </label>
            <select
              id="compare-target-select"
              value={effectiveTarget?.id ?? ''}
              onChange={(e) => setTargetScanId(e.target.value)}
              disabled={completedScans.length < 2}
              className="sg-surface-hover w-full rounded-md border border-[#2D3748] bg-[#0B0D12] px-3 py-2 font-mono text-xs text-white tabular-nums hover:border-slate-500 focus:border-blue-500 focus:outline-none disabled:opacity-50"
            >
              {completedScans.map((scan) => (
                <option key={scan.id} value={scan.id}>
                  {scan.id} · {formatTimestamp(scan.startedAt)}
                </option>
              ))}
            </select>
          </div>
        </section>

        {loadingComparison ? (
          <section className="rounded-xl border border-[#1F2735] bg-[#11151D] p-10 text-center text-sm text-slate-400">
            Loading scan comparison...
          </section>
        ) : !comparison || !verdict ? (
          <section className="rounded-xl border border-[#1F2735] bg-[#11151D] p-10 text-center space-y-3">
            <h2 className="font-display text-base font-semibold text-white">
              Select two distinct completed scans to compare
            </h2>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              {completedScans.length < 2
                ? 'This website currently has fewer than two completed scans. Run a follow-up scan or select another website with at least two completed scans.'
                : 'Baseline and Current are set to the same scan. Choose two different scans above.'}
            </p>
          </section>
        ) : (
          <div className="space-y-8">
            <section className="rounded-xl sg-obsidian-card p-6">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
                <div>
                  <div className="flex items-center gap-2">
                    <p className={`text-sm font-semibold ${VERDICT_META[verdict].textClass}`}>
                      {VERDICT_META[verdict].label}
                    </p>
                    {dataMode === 'demo' && <DemoDataBadge />}
                  </div>
                  <p className="mt-1 font-mono text-xs text-slate-400">
                    {comparison.baselineScanId} → {comparison.currentScanId}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-6 font-mono text-xs tabular-nums">
                  {comparison.healthScore && comparison.healthScore.delta !== null && (
                    <div>
                      <span className="text-slate-500 block">Health Change</span>
                      <span
                        className={`text-base font-bold ${
                          comparison.healthScore.delta > 0
                            ? 'text-emerald-400'
                            : comparison.healthScore.delta < 0
                              ? 'text-red-400'
                              : 'text-slate-200'
                        }`}
                      >
                        {comparison.healthScore.delta > 0 ? '+' : ''}
                        {comparison.healthScore.delta}% ({comparison.healthScore.before}% →{' '}
                        {comparison.healthScore.after}%)
                      </span>
                    </div>
                  )}
                  <div>
                    <span className="text-slate-500 block">New Issues</span>
                    <span className="text-base font-bold text-red-400">
                      +{comparison.issueCounts.new}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Resolved</span>
                    <span className="text-base font-bold text-emerald-400">
                      -{comparison.issueCounts.resolved}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Persistent</span>
                    <span className="text-base font-bold text-slate-200">
                      {comparison.issueCounts.persistent}
                    </span>
                  </div>
                  {comparison.issueCounts.unknown > 0 && (
                    <div>
                      <span className="text-slate-500 block">Unknown</span>
                      <span className="text-base font-bold text-amber-300">
                        {comparison.issueCounts.unknown}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-5">
                <div className="flex items-center gap-2 mb-3">
                  <h2 className="font-display text-sm font-semibold text-white">
                    Performance &amp; Health Deltas
                  </h2>
                  {dataMode === 'demo' && <DemoDataBadge />}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#1F2735] text-slate-400">
                      <tr>
                        <th className="py-2.5 pr-4 font-medium">Metric</th>
                        <th className="py-2.5 px-4 font-medium text-right">Baseline</th>
                        <th className="py-2.5 px-4 font-medium text-right">Current</th>
                        <th className="py-2.5 px-4 font-medium text-right">Delta</th>
                        <th className="py-2.5 pl-4 font-medium text-right">Assessment</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1F2735] font-mono tabular-nums">
                      {comparison.healthScore && (
                        <tr>
                          <td className="py-3 pr-4 font-sans text-slate-200">Health Score</td>
                          <td className="py-3 px-4 text-right text-slate-400">
                            {comparison.healthScore.before !== null
                              ? `${comparison.healthScore.before}%`
                              : '—'}
                          </td>
                          <td className="py-3 px-4 text-right text-white">
                            {comparison.healthScore.after !== null
                              ? `${comparison.healthScore.after}%`
                              : '—'}
                          </td>
                          <td className="py-3 px-4 text-right text-slate-300">
                            {comparison.healthScore.delta !== null
                              ? `${comparison.healthScore.delta > 0 ? '+' : ''}${comparison.healthScore.delta}%`
                              : '—'}
                          </td>
                          <td className="py-3 pl-4 text-right font-sans">
                            {comparison.healthScore.delta === null ||
                            comparison.healthScore.delta === 0 ? (
                              <span className="inline-flex items-center gap-1 text-slate-500">
                                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                                Unchanged
                              </span>
                            ) : comparison.healthScore.delta > 0 ? (
                              <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                                Improved
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-red-400 font-medium">
                                <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                                Degraded
                              </span>
                            )}
                          </td>
                        </tr>
                      )}
                      <tr>
                        <td className="py-3 pr-4 font-sans text-slate-200">Load / Scan Duration</td>
                        <td className="py-3 px-4 text-right text-slate-400">
                          {formatDurationMs(loadTime?.before)}
                        </td>
                        <td className="py-3 px-4 text-right text-white">
                          {formatDurationMs(loadTime?.after)}
                        </td>
                        <td className="py-3 px-4 text-right text-slate-300">
                          {loadTime?.delta !== null && loadTime?.delta !== undefined
                            ? `${loadTime.delta > 0 ? '+' : ''}${loadTime.delta} ms${
                                loadTime.deltaPercent !== null
                                  ? ` (${loadTime.deltaPercent > 0 ? '+' : ''}${loadTime.deltaPercent}%)`
                                  : ''
                              }`
                            : '—'}
                        </td>
                        <td className="py-3 pl-4 text-right font-sans">
                          {loadTime?.delta === null ||
                          loadTime?.delta === undefined ||
                          Math.abs(loadTime.delta) < 50 ? (
                            <span className="inline-flex items-center gap-1 text-slate-500">
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                              Within threshold
                            </span>
                          ) : loadTime.delta < 0 ? (
                            <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                              Faster
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-red-400 font-medium">
                              <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                              Slower
                            </span>
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="rounded-xl sg-obsidian-card p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                  <h3 className="inline-flex items-center gap-2 font-display text-sm font-semibold text-red-300 tabular-nums">
                    <PlusCircle className="h-4 w-4 text-red-400" aria-hidden="true" />
                    Newly Detected ({comparison.newIssues.length})
                  </h3>
                </div>
                {comparison.newIssues.length === 0 ? (
                  <p className="text-xs text-[#94A3B8] py-4">
                    No new issues introduced in the current scan.
                  </p>
                ) : (
                  <ul className="divide-y divide-white/[0.06]">
                    {comparison.newIssues.map((issue) => (
                      <li key={issue.id} className="py-3 first:pt-0 space-y-1.5">
                        <SeverityLabel severity={issue.severity} />
                        <p className="text-xs font-medium text-[#F8FAFC] leading-snug">{issue.title}</p>
                        <p className="font-mono text-[11px] text-[#94A3B8] truncate">
                          {issue.pageUrl}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl sg-obsidian-card p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                  <h3 className="inline-flex items-center gap-2 font-display text-sm font-semibold text-emerald-300 tabular-nums">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                    Resolved ({comparison.resolvedIssues.length})
                  </h3>
                </div>
                {comparison.resolvedIssues.length === 0 ? (
                  <p className="text-xs text-[#94A3B8] py-4">
                    No previously open issues were resolved between these scans.
                  </p>
                ) : (
                  <ul className="divide-y divide-white/[0.06]">
                    {comparison.resolvedIssues.map((issue) => (
                      <li key={issue.id} className="py-3 first:pt-0 space-y-1.5">
                        <SeverityLabel severity={issue.severity} />
                        <p className="text-xs font-medium text-slate-200 leading-snug">
                          {issue.title}
                        </p>
                        <p className="font-mono text-[11px] text-[#94A3B8] truncate">
                          {issue.pageUrl}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl sg-obsidian-card p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                  <h3 className="inline-flex items-center gap-2 font-display text-sm font-semibold text-slate-200 tabular-nums">
                    <Minus className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
                    Persistent ({comparison.persistentIssues.length})
                  </h3>
                </div>
                {comparison.persistentIssues.length === 0 ? (
                  <p className="text-xs text-[#94A3B8] py-4">
                    No recurring issues carried over between scans.
                  </p>
                ) : (
                  <ul className="divide-y divide-white/[0.06]">
                    {comparison.persistentIssues.map((issue) => (
                      <li key={issue.id} className="py-3 first:pt-0 space-y-1.5">
                        <SeverityLabel severity={issue.severity} />
                        <p className="text-xs font-medium text-slate-200 leading-snug">
                          {issue.title}
                        </p>
                        <p className="font-mono text-[11px] text-[#94A3B8] truncate">
                          {issue.pageUrl}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            {comparison.unknownIssues.length > 0 && (
              <section className="rounded-xl sg-obsidian-card p-5 space-y-3">
                <h3 className="inline-flex items-center gap-2 font-display text-sm font-semibold text-amber-300 tabular-nums">
                  <HelpCircle className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  Unknown / Unevaluated Comparison Status ({comparison.unknownIssues.length})
                </h3>
                <ul className="divide-y divide-white/[0.06]">
                  {comparison.unknownIssues.map((issue) => (
                    <li key={issue.id} className="py-3 first:pt-0 space-y-1">
                      <SeverityLabel severity={issue.severity} />
                      <p className="text-xs font-medium text-slate-200">{issue.title}</p>
                      <p className="font-mono text-[11px] text-[#94A3B8]">{issue.pageUrl}</p>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}

        <section className="rounded-xl sg-obsidian-card overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.08]">
            <h2 className="font-display text-base font-semibold text-[#F8FAFC] tabular-nums">
              Recorded Completed Scans ({completedScans.length})
            </h2>
          </div>
          {completedScans.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#94A3B8]">
              No completed scans recorded for this website.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/[0.08] text-xs text-[#94A3B8]">
                  <tr>
                    <th className="py-3 pl-6 pr-4 font-medium">Scan ID</th>
                    <th className="py-3 px-4 font-medium">Timestamp</th>
                    <th className="py-3 px-4 font-medium text-right">Health / Severity</th>
                    <th className="py-3 px-4 font-medium text-right">Duration</th>
                    <th className="py-3 px-4 font-medium text-right">Issues</th>
                    <th className="py-3 pl-4 pr-6 font-medium text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {completedScans.map((scan) => {
                    const summary = scan.summary;
                    return (
                      <tr key={scan.id} className="sg-surface-hover hover:bg-[#171A24]">
                        <td className="py-4 pl-6 pr-4 font-mono text-xs text-white tabular-nums">
                          {scan.id}
                        </td>
                        <td className="py-4 px-4 font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
                          {formatTimestamp(scan.startedAt)}
                        </td>
                        <td className="py-4 px-4 text-right font-mono text-xs text-white tabular-nums">
                          {summary
                            ? summary.healthScore !== null
                              ? `${summary.healthScore}%`
                              : `${summary.critical}C / ${summary.high}H / ${summary.medium}M / ${summary.low}L`
                            : '—'}
                        </td>
                        <td className="py-4 px-4 text-right font-mono text-xs text-slate-300 tabular-nums">
                          {formatDurationMs(summary?.durationMs)}
                        </td>
                        <td className="py-4 px-4 text-right font-mono text-xs text-slate-300 tabular-nums">
                          {getScanTotalIssues(summary)}
                        </td>
                        <td className="py-4 pl-4 pr-6 text-right whitespace-nowrap space-x-3">
                          <button
                            type="button"
                            onClick={() => navigate({ page: 'scan-results', scanId: scan.id })}
                            className="sg-press inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300"
                          >
                            Results
                            <ArrowRight className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </WorkspaceLayout>
  );
}
