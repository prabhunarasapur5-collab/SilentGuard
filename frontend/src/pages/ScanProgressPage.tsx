import { useEffect } from 'react';
import {
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  Circle,
  FileText,
  Loader2,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { WorkspaceLayout } from '../components/WorkspaceLayout';
import { DemoDataBadge } from '../components/SeverityLabel';
import { ScanStageId, ScanStatus } from '../types/silentguard';
import { SCAN_PIPELINE_STAGES } from '../data/demoProvider';
import { formatTimestamp, getScanTotalIssues } from '../utils/filtering';

interface ScanProgressPageProps {
  scanId: string;
}

const STAGE_ORDER: ScanStageId[] = SCAN_PIPELINE_STAGES.map((s) => s.id);

export function ScanProgressPage({ scanId }: ScanProgressPageProps) {
  const { dataMode, getScanById, getProjectById, refreshScanById, navigate } = useApp();
  const scan = getScanById(scanId);
  const project = scan ? getProjectById(scan.projectId) : undefined;

  const isTerminal =
    scan?.status === ScanStatus.Completed ||
    scan?.status === ScanStatus.Failed ||
    scan?.status === ScanStatus.Cancelled;

  // Poll GET /api/v1/scans/:scanId every 2 seconds while a Live Mode scan is queued or running.
  useEffect(() => {
    if (dataMode !== 'live') return;
    if (scan && isTerminal) return;

    let cancelled = false;
    const poll = () => {
      if (!cancelled) {
        void refreshScanById(scanId);
      }
    };

    if (!scan) {
      poll();
    }

    const intervalId = window.setInterval(poll, 2000);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [dataMode, isTerminal, refreshScanById, scan, scanId]);

  if (!scan) {
    return (
      <WorkspaceLayout breadcrumbs={['SilentGuard', 'Scan Progress', 'Not Found']}>
        <div className="rounded-xl border border-[#1F2735] bg-[#11151D] p-10 text-center space-y-4">
          <h1 className="font-display text-lg font-semibold text-white">Scan not found</h1>
          <p className="text-sm text-slate-400">
            Could not locate scan <span className="font-mono">{scanId}</span>.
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

  const isCompleted = scan.status === ScanStatus.Completed;
  const isFailed = scan.status === ScanStatus.Failed;
  const isCancelled = scan.status === ScanStatus.Cancelled;
  const progressPct = isCompleted
    ? 100
    : Math.max(0, Math.min(100, Math.round(scan.progress.percent)));
  const currentStageIndex = STAGE_ORDER.indexOf(scan.progress.stage);
  const displayName = project?.name ?? scan.targetUrl;

  return (
    <WorkspaceLayout
      breadcrumbs={['SilentGuard', displayName, 'Scan Inspection']}
      primaryAction={
        isCompleted ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate({ page: 'diagnostic-report', scanId: scan.id })}
              className="sg-press inline-flex items-center gap-2 rounded-md border border-[#2D3748] bg-[#11151D] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-[#161B26] hover:border-slate-500 hover:text-white whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              Diagnostic Report
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: 'scan-results', scanId: scan.id })}
              className="sg-press inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 whitespace-nowrap"
            >
              View Scan Results
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : undefined
      }
    >
      <div className="max-w-4xl space-y-6">
        <section className="rounded-xl sg-obsidian-card p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p
                  className={`text-xs font-medium ${
                    isFailed || isCancelled
                      ? 'text-red-400'
                      : isCompleted
                        ? 'text-emerald-400'
                        : 'text-blue-400'
                  }`}
                >
                  {isCompleted
                    ? 'Inspection Complete'
                    : isFailed
                      ? 'Scan Failed'
                      : isCancelled
                        ? 'Scan Cancelled'
                        : 'Active Browser Inspection'}
                </p>
                {dataMode === 'demo' && <DemoDataBadge />}
              </div>
              <h1 className="mt-1 font-display text-2xl font-bold tracking-[-0.03em] text-[#F8FAFC]">
                {displayName}
              </h1>
              <p className="mt-1 font-mono text-xs text-[#94A3B8] tabular-nums break-all">
                {scan.targetUrl} · Started {formatTimestamp(scan.startedAt)} · Stage:{' '}
                <span className="text-slate-200">{scan.progress.stage}</span>
              </p>
            </div>
            <div className="text-left sm:text-right shrink-0">
              <span
                data-testid="scan-progress-pct"
                className="font-mono text-3xl font-bold text-[#F8FAFC] tabular-nums"
              >
                {progressPct}%
              </span>
              <p className="text-xs text-[#94A3B8] font-mono tabular-nums capitalize">
                Status: {scan.status}
              </p>
            </div>
          </div>

          <div
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Scan completion percentage"
            className="h-2 w-full rounded-full bg-[#090A0F] border border-white/[0.06] overflow-hidden"
          >
            <div
              className={`h-full transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isFailed || isCancelled
                  ? 'bg-red-500'
                  : isCompleted
                    ? 'bg-emerald-500'
                    : 'bg-blue-500'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <p className="text-xs text-slate-300">{scan.progress.message}</p>
        </section>

        {(isFailed || isCancelled) && (
          <section
            role="alert"
            className="sg-panel-enter rounded-xl border border-red-500/35 bg-red-950/20 p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-red-400" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="font-display text-base font-semibold text-red-200">
                  {isFailed ? 'Scan could not complete' : 'Scan was cancelled'}
                </h2>
                <p className="text-sm text-slate-200 leading-relaxed">
                  {scan.error?.message ??
                    (isCancelled
                      ? 'This scan was cancelled before completion.'
                      : 'The inspection engine reported a failure during execution.')}
                </p>
                {scan.error?.code && (
                  <p className="font-mono text-xs text-red-300/80">
                    Error code: {scan.error.code}
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  navigate({ page: 'project-details', projectId: scan.projectId })
                }
                className="sg-press rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Back to Website Details
              </button>
              <button
                type="button"
                onClick={() => navigate({ page: 'dashboard' })}
                className="sg-press rounded-md border border-[#2D3748] bg-[#161B26] px-4 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white"
              >
                Return to Dashboard
              </button>
            </div>
          </section>
        )}

        <section
          aria-label="Inspection stages"
          className="rounded-xl sg-obsidian-card divide-y divide-white/[0.06]"
        >
          {SCAN_PIPELINE_STAGES.map((stageMeta, idx) => {
            let state: 'completed' | 'running' | 'failed' | 'pending' = 'pending';
            if (isCompleted || scan.progress.stage === ScanStageId.Completed) {
              state = 'completed';
            } else if (isFailed || isCancelled || scan.progress.stage === ScanStageId.Failed) {
              if (currentStageIndex >= 0 && idx < currentStageIndex) state = 'completed';
              else if (currentStageIndex === idx || (currentStageIndex === -1 && idx === 0))
                state = 'failed';
              else state = 'pending';
            } else if (currentStageIndex > idx) {
              state = 'completed';
            } else if (currentStageIndex === idx) {
              state = 'running';
            }

            const statusLabel =
              state === 'completed'
                ? 'Completed'
                : state === 'running'
                  ? 'In progress'
                  : state === 'failed'
                    ? isCancelled
                      ? 'Cancelled'
                      : 'Failed'
                    : 'Queued';

            const statusColor =
              state === 'completed'
                ? 'text-emerald-400'
                : state === 'running'
                  ? 'text-blue-400'
                  : state === 'failed'
                    ? 'text-red-400'
                    : 'text-slate-500';

            const message =
              state === 'running'
                ? scan.progress.message
                : state === 'completed'
                  ? stageMeta.completedMessage
                  : state === 'failed'
                    ? (scan.error?.message ?? scan.progress.message)
                    : stageMeta.pendingMessage;

            return (
              <div
                key={stageMeta.id}
                className={`sg-surface-hover px-6 py-4 flex items-start justify-between gap-4 ${
                  state === 'running' ? 'bg-blue-950/15' : ''
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="mt-0.5 shrink-0" aria-hidden="true">
                    {state === 'running' && (
                      <Loader2 className="h-4 w-4 text-blue-400 animate-spin" />
                    )}
                    {state === 'completed' && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    )}
                    {state === 'failed' && <XCircle className="h-4 w-4 text-red-400" />}
                    {state === 'pending' && <Circle className="h-4 w-4 text-slate-600" />}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-slate-500 tabular-nums">
                        {String(stageMeta.index).padStart(2, '0')}.
                      </span>
                      <h2 className="text-sm font-medium text-white">{stageMeta.label}</h2>
                      <span className="font-mono text-[11px] text-slate-500">
                        ({stageMeta.id})
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400 leading-relaxed">{message}</p>
                  </div>
                </div>

                <div className={`text-xs font-medium whitespace-nowrap shrink-0 ${statusColor}`}>
                  {statusLabel}
                </div>
              </div>
            );
          })}
        </section>

        {isCompleted && scan.summary && (
          <section className="rounded-xl border border-blue-500/30 bg-[#11151D] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Inspection finished — {getScanTotalIssues(scan.summary)} finding(s) recorded
              </h2>
              <p className="mt-1 text-xs text-slate-400 font-mono tabular-nums">
                {scan.summary.critical} critical · {scan.summary.high} high ·{' '}
                {scan.summary.medium} medium · {scan.summary.low} low
                {scan.summary.healthScore !== null
                  ? ` · Health score ${scan.summary.healthScore}%`
                  : ''}
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => navigate({ page: 'scan-results', scanId: scan.id })}
                className="sg-press inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 whitespace-nowrap"
              >
                Open Scan Results
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => navigate({ page: 'diagnostic-report', scanId: scan.id })}
                className="sg-press rounded-md border border-[#2D3748] bg-[#161B26] px-4 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white whitespace-nowrap"
              >
                Diagnostic Report
              </button>
            </div>
          </section>
        )}
      </div>
    </WorkspaceLayout>
  );
}
