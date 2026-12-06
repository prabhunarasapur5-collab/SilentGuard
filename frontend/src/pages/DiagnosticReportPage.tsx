import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Download,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { WorkspaceLayout } from '../components/WorkspaceLayout';
import { ConfidenceLabel, DemoDataBadge } from '../components/SeverityLabel';
import { DiagnosticReport } from '../types/silentguard';
import { formatTimestamp, getScanTotalIssues } from '../utils/filtering';

interface DiagnosticReportPageProps {
  scanId: string;
}

export function DiagnosticReportPage({ scanId }: DiagnosticReportPageProps) {
  const { dataMode, getScanById, getProjectById, loadDiagnosticReport, navigate } = useApp();
  const scan = getScanById(scanId);
  const project = scan ? getProjectById(scan.projectId) : undefined;

  const [report, setReport] = useState<DiagnosticReport | null>(null);
  const [notReady, setNotReady] = useState(false);
  const [notReadyMessage, setNotReadyMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    const res = await loadDiagnosticReport(scanId);
    setReport(res.report);
    setNotReady(res.notReady);
    setNotReadyMessage(res.notReady ? res.error : null);
    setLoading(false);
  }, [loadDiagnosticReport, scanId]);

  useEffect(() => {
    void fetchReport();
  }, [fetchReport]);

  const handleExportJson = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `silentguard-report-${report.scanId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const displayName = project?.name ?? scan?.targetUrl ?? scanId;
  const summary = scan?.summary ?? null;
  const healthScore = summary?.healthScore ?? null;

  if (loading) {
    return (
      <WorkspaceLayout breadcrumbs={['SilentGuard', displayName, 'Diagnostic Report']}>
        <div className="max-w-4xl space-y-4">
          <div className="h-32 rounded-xl border border-[#1F2735] bg-[#11151D] animate-pulse" />
          <div className="h-64 rounded-xl border border-[#1F2735] bg-[#11151D] animate-pulse" />
        </div>
      </WorkspaceLayout>
    );
  }

  if (notReady) {
    return (
      <WorkspaceLayout
        breadcrumbs={['SilentGuard', displayName, 'Diagnostic Report']}
        primaryAction={
          <button
            type="button"
            onClick={() => navigate({ page: 'scan-results', scanId })}
            className="sg-press inline-flex items-center gap-2 rounded-md border border-[#2D3748] bg-[#11151D] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-[#161B26] hover:border-slate-500 hover:text-white whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Scan Results
          </button>
        }
      >
        <div className="max-w-3xl rounded-xl border border-amber-500/30 bg-[#11151D] p-8 text-center space-y-4">
          <Clock className="h-8 w-8 text-amber-400 mx-auto" aria-hidden="true" />
          <h1 className="font-display text-lg font-semibold text-white">
            Diagnostic report is still generating...
          </h1>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            {notReadyMessage ??
              'The backend returned HTTP 409 (REPORT_NOT_READY) while synthesizing evidence into the diagnostic report.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => void fetchReport()}
              className="sg-press inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Check Again
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: 'scan-results', scanId })}
              className="sg-press rounded-md border border-[#2D3748] bg-[#161B26] px-4 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white"
            >
              View Scan Issues Meanwhile
            </button>
          </div>
        </div>
      </WorkspaceLayout>
    );
  }

  if (!report) {
    return (
      <WorkspaceLayout breadcrumbs={['SilentGuard', 'Diagnostic Report']}>
        <div className="rounded-xl border border-[#1F2735] bg-[#11151D] p-10 text-center space-y-4">
          <h1 className="font-display text-lg font-semibold text-white">
            Diagnostic report unavailable
          </h1>
          <p className="text-sm text-slate-400">
            Could not retrieve the report from GET /api/v1/scans/{scanId}/report.
          </p>
          <button
            type="button"
            onClick={() => navigate({ page: 'dashboard' })}
            className="rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500"
          >
            Return to Dashboard
          </button>
        </div>
      </WorkspaceLayout>
    );
  }

  const healthColor =
    healthScore === null
      ? 'text-slate-200'
      : healthScore >= 88
        ? 'text-emerald-400'
        : healthScore >= 75
          ? 'text-amber-400'
          : 'text-red-400';

  return (
    <WorkspaceLayout
      breadcrumbs={['SilentGuard', displayName, 'Diagnostic Report']}
      primaryAction={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate({ page: 'scan-results', scanId: report.scanId })}
            className="sg-press inline-flex items-center gap-2 rounded-md border border-[#2D3748] bg-[#11151D] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-[#161B26] hover:border-slate-500 hover:text-white whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Scan Results
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="sg-press inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export JSON
          </button>
        </div>
      }
    >
      <div className="max-w-5xl space-y-8">
        <section className="rounded-xl sg-obsidian-card p-6 sm:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#94A3B8]">
                <span>Diagnostic Report</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Generated: {formatTimestamp(report.generatedAt)}
                </span>
                {dataMode === 'demo' && <DemoDataBadge />}
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-[#F8FAFC]">
                {displayName}
              </h1>
              {scan && (
                <p className="font-mono text-xs text-[#94A3B8] break-all">
                  {scan.targetUrl} · Scan {report.scanId}
                </p>
              )}
            </div>

            {summary && (
              <div className="rounded-lg border border-white/[0.08] bg-[#090A0F] px-5 py-4 text-left md:text-right shrink-0">
                <p className="text-xs text-[#94A3B8]">
                  {healthScore !== null ? 'Scan Health Score' : 'Issue Severity Summary'}
                </p>
                {healthScore !== null ? (
                  <p className={`mt-1 font-mono text-3xl font-bold tabular-nums ${healthColor}`}>
                    {healthScore}%
                  </p>
                ) : (
                  <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#F8FAFC]">
                    <span className="text-red-400">{summary.critical}C</span>{' '}
                    <span className="text-orange-400">{summary.high}H</span>{' '}
                    <span className="text-amber-400">{summary.medium}M</span>{' '}
                    <span className="text-sky-400">{summary.low}L</span>
                  </p>
                )}
                <p className="mt-0.5 text-xs font-medium text-slate-300 font-mono tabular-nums">
                  {getScanTotalIssues(summary)} finding(s) · {summary.pagesChecked} pages
                </p>
              </div>
            )}
          </div>

          <div className="border-t border-white/[0.08] pt-5 space-y-2">
            <h2 className="text-xs font-semibold text-slate-300">Executive Summary</h2>
            <p className="text-sm leading-relaxed text-slate-200">{report.summary}</p>
          </div>

          <div className="rounded-lg border border-white/[0.08] bg-[#0D0F16] p-5 space-y-2.5">
            <h2 className="text-xs font-semibold text-blue-400">Recommended Actions</h2>
            <ol className="space-y-1.5 text-sm text-slate-200 list-decimal list-inside">
              {report.recommendedActions.map((action, idx) => (
                <li key={`${action}-${idx}`} className="leading-relaxed">
                  {action}
                </li>
              ))}
            </ol>
          </div>

          <div className="flex items-start gap-3 text-xs text-[#94A3B8] leading-relaxed pt-1">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-medium text-slate-300">Limitations &amp; Read-Only Boundary</p>
              <ul className="space-y-1">
                {report.limitations.map((lim, idx) => (
                  <li key={`${lim}-${idx}`}>• {lim}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className="rounded-xl sg-obsidian-card p-6 space-y-3">
          <h2 className="font-display text-base font-semibold text-[#F8FAFC] tabular-nums">
            Key Findings ({report.keyFindings.length})
          </h2>
          <ul className="space-y-2 text-sm text-slate-200">
            {report.keyFindings.map((finding, idx) => (
              <li
                key={`${finding}-${idx}`}
                className="rounded-md border border-white/[0.08] bg-[#090A0F] px-4 py-3 font-mono text-xs leading-relaxed"
              >
                {finding}
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#F8FAFC] tabular-nums">
            Likely Causes ({report.likelyCauses.length})
          </h2>

          {report.likelyCauses.length === 0 ? (
            <div className="rounded-xl sg-obsidian-card p-6 text-sm text-[#94A3B8]">
              No failure causes reported for this scan.
            </div>
          ) : (
            report.likelyCauses.map((cause, idx) => (
              <article
                key={`${cause.text}-${idx}`}
                className="sg-obsidian-card sg-card-interactive rounded-xl p-6 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs text-[#94A3B8] tabular-nums">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <ConfidenceLabel confidence={cause.confidence} />
                  </div>
                  {cause.basedOnIssueIds.length > 0 && (
                    <span className="font-mono text-[11px] text-[#94A3B8] tabular-nums">
                      Based on issue(s): {cause.basedOnIssueIds.join(', ')}
                    </span>
                  )}
                </div>
                <p className="text-sm leading-relaxed text-slate-200">{cause.text}</p>
              </article>
            ))
          )}
        </section>
      </div>
    </WorkspaceLayout>
  );
}
