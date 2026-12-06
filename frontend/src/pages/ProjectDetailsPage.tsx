import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Edit2,
  ExternalLink,
  FileText,
  GitCompare,
  Loader2,
  Play,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { WorkspaceLayout } from '../components/WorkspaceLayout';
import {
  DemoDataBadge,
  ScanStatusLabel,
  SeverityLabel,
} from '../components/SeverityLabel';
import {
  formatDurationMs,
  formatRelativeTime,
  formatTimestamp,
  getScanTotalIssues,
} from '../utils/filtering';
import {
  IssueSeverity,
  ProjectCheck,
  ProjectCheckInput,
  ProjectCheckType,
  ScanStatus,
} from '../types/silentguard';
import { MAX_PROJECT_CHECKS, validateProjectCheck } from '../utils/validators';

interface ProjectDetailsPageProps {
  projectId: string;
}

export function ProjectDetailsPage({ projectId }: ProjectDetailsPageProps) {
  const {
    dataMode,
    getProjectById,
    getScansForProject,
    issuesByScan,
    loadScanIssues,
    loadProjectChecks,
    saveProjectChecks,
    startScanForProject,
    navigate,
  } = useApp();

  const project = getProjectById(projectId);
  const projectScans = getScansForProject(projectId);
  const latestScan = projectScans[0];

  const [forceEmbedAttempt, setForceEmbedAttempt] = useState(false);
  const [embedBlockedByUserOrError, setEmbedBlockedByUserOrError] = useState(false);

  const [checks, setChecks] = useState<ProjectCheck[]>([]);
  const [loadingChecks, setLoadingChecks] = useState(false);
  const [savingChecks, setSavingChecks] = useState(false);
  const [checkFormOpen, setCheckFormOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [checkName, setCheckName] = useState('');
  const [checkType, setCheckType] = useState<ProjectCheckType>(ProjectCheckType.ElementVisible);
  const [checkPageUrl, setCheckPageUrl] = useState('');
  const [checkSelector, setCheckSelector] = useState('');
  const [checkExpectedText, setCheckExpectedText] = useState('');
  const [checkSeverity, setCheckSeverity] = useState<IssueSeverity>(IssueSeverity.High);
  const [checkEnabled, setCheckEnabled] = useState(true);
  const [checkFormError, setCheckFormError] = useState<string | null>(null);
  const [checkFeedback, setCheckFeedback] = useState<string | null>(null);

  // Reset preview fallback & form states whenever projectId changes.
  useEffect(() => {
    setForceEmbedAttempt(false);
    setEmbedBlockedByUserOrError(false);
    setCheckFormOpen(false);
    setEditingIndex(null);
    setCheckFormError(null);
    setCheckFeedback(null);
  }, [projectId]);

  useEffect(() => {
    if (!project) return;
    let cancelled = false;
    setLoadingChecks(true);
    void loadProjectChecks(project.id).then((loaded) => {
      if (!cancelled) {
        setChecks(loaded);
        setLoadingChecks(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadProjectChecks, project]);

  useEffect(() => {
    if (latestScan && latestScan.status === ScanStatus.Completed && !issuesByScan[latestScan.id]) {
      void loadScanIssues(latestScan.id);
    }
  }, [issuesByScan, latestScan, loadScanIssues]);

  if (!project) {
    return (
      <WorkspaceLayout breadcrumbs={['SilentGuard', 'Websites', 'Not Found']}>
        <div className="rounded-xl border border-[#1F2735] bg-[#11151D] p-10 text-center space-y-4">
          <h1 className="font-display text-lg font-semibold text-white">Website not found</h1>
          <p className="text-sm text-slate-400">
            The selected website does not exist in the current workspace dataset.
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

  const latestIssues = latestScan ? (issuesByScan[latestScan.id] ?? []) : [];
  const latestSummary = latestScan?.summary ?? null;
  const latestHealthScore = project.latestScan?.healthScore ?? latestSummary?.healthScore ?? null;
  const latestIsInProgress =
    latestScan?.status === ScanStatus.Queued || latestScan?.status === ScanStatus.Running;
  const completedScansCount = projectScans.filter(
    (s) => s.status === ScanStatus.Completed
  ).length;

  const isHttpUrl = /^https?:\/\//i.test(project.url);
  const isExampleDemoDomain = /\.example(\/|$)/i.test(project.url);
  const showIframe =
    isHttpUrl &&
    !isExampleDemoDomain &&
    (!embedBlockedByUserOrError || forceEmbedAttempt);

  const openAddCheckForm = () => {
    setEditingIndex(null);
    setCheckName('');
    setCheckType(ProjectCheckType.ElementVisible);
    setCheckPageUrl(project.url);
    setCheckSelector('');
    setCheckExpectedText('');
    setCheckSeverity(IssueSeverity.High);
    setCheckEnabled(true);
    setCheckFormError(null);
    setCheckFeedback(null);
    setCheckFormOpen(true);
  };

  const openEditCheckForm = (idx: number) => {
    const target = checks[idx];
    if (!target) return;
    setEditingIndex(idx);
    setCheckName(target.name);
    setCheckType(target.type);
    setCheckPageUrl(target.pageUrl);
    setCheckSelector(target.selector ?? '');
    setCheckExpectedText(target.expectedText ?? '');
    setCheckSeverity(target.severity);
    setCheckEnabled(target.enabled);
    setCheckFormError(null);
    setCheckFeedback(null);
    setCheckFormOpen(true);
  };

  const persistChecksList = async (nextChecks: ProjectCheckInput[], successMsg: string) => {
    setSavingChecks(true);
    setCheckFormError(null);
    setCheckFeedback(null);
    try {
      const { checks: saved, error } = await saveProjectChecks(project.id, nextChecks);
      if (error || !saved) {
        setCheckFormError(error ?? 'Failed to save assertions.');
        return false;
      }
      setChecks(saved);
      setCheckFeedback(successMsg);
      return true;
    } finally {
      setSavingChecks(false);
    }
  };

  const handleSaveCheckForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingIndex === null && checks.length >= MAX_PROJECT_CHECKS) {
      setCheckFormError(`Maximum of ${MAX_PROJECT_CHECKS} assertions per website reached.`);
      return;
    }

    const validation = validateProjectCheck(
      {
        name: checkName,
        type: checkType,
        pageUrl: checkPageUrl,
        selector: checkSelector,
        expectedText: checkExpectedText,
        severity: checkSeverity,
        enabled: checkEnabled,
      },
      project.url
    );

    if (!validation.valid || !validation.normalizedCheck) {
      setCheckFormError(validation.error ?? 'Invalid assertion fields.');
      return;
    }

    const baseInputs: ProjectCheckInput[] = checks.map(({ id: _id, ...rest }) => rest);
    const updated =
      editingIndex !== null
        ? baseInputs.map((item, i) => (i === editingIndex ? validation.normalizedCheck! : item))
        : [...baseInputs, validation.normalizedCheck];

    const ok = await persistChecksList(
      updated,
      editingIndex !== null ? 'Assertion updated.' : 'Assertion added.'
    );
    if (ok) {
      setCheckFormOpen(false);
      setEditingIndex(null);
    }
  };

  const handleToggleCheck = async (idx: number) => {
    const updated: ProjectCheckInput[] = checks.map(({ id: _id, ...rest }, i) =>
      i === idx ? { ...rest, enabled: !rest.enabled } : rest
    );
    await persistChecksList(updated, 'Assertion status updated.');
  };

  const handleRemoveCheck = async (idx: number) => {
    const updated: ProjectCheckInput[] = checks
      .filter((_, i) => i !== idx)
      .map(({ id: _id, ...rest }) => rest);
    await persistChecksList(updated, 'Assertion removed.');
  };

  return (
    <WorkspaceLayout
      breadcrumbs={['SilentGuard', 'Websites', project.name]}
      primaryAction={
        <div className="flex items-center gap-2">
          {completedScansCount >= 2 && (
            <button
              type="button"
              onClick={() => navigate({ page: 'history', projectId: project.id })}
              className="sg-press inline-flex items-center gap-2 rounded-md border border-[#2D3748] bg-[#11151D] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-[#161B26] hover:border-slate-500 hover:text-white whitespace-nowrap"
            >
              <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
              Compare Scans
            </button>
          )}
          <button
            type="button"
            onClick={() => void startScanForProject(project)}
            className="sg-press inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            Start Scan
          </button>
        </div>
      }
    >
      <div className="space-y-8">
        <section className="rounded-xl sg-obsidian-card p-6">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-3 text-xs text-[#94A3B8]">
                {project.latestScan ? (
                  <ScanStatusLabel status={project.latestScan.status} />
                ) : (
                  <span className="text-[#94A3B8]">Awaiting first scan</span>
                )}
                <span aria-hidden="true">·</span>
                <span>Public URL Inspection</span>
                {dataMode === 'demo' && <DemoDataBadge />}
              </div>
              <h1 className="font-display text-2xl font-bold tracking-[-0.03em] text-[#F8FAFC]">
                {project.name}
              </h1>
              <p className="font-mono text-xs text-[#94A3B8] break-all">{project.url}</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 lg:gap-6 shrink-0 border-t lg:border-t-0 pt-4 lg:pt-0 border-white/[0.08]">
              <div>
                <p className="text-xs text-slate-400">
                  {latestHealthScore !== null ? 'Health Score' : 'Issue Severity'}
                </p>
                <p className="mt-1 font-mono text-lg font-semibold text-white tabular-nums">
                  {latestHealthScore !== null
                    ? `${latestHealthScore}%`
                    : latestSummary
                      ? `${latestSummary.critical}C / ${latestSummary.high}H / ${latestSummary.medium}M / ${latestSummary.low}L`
                      : '--'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Last Scan</p>
                <p className="mt-1 font-mono text-sm font-medium text-slate-200 tabular-nums">
                  {formatRelativeTime(project.latestScan?.completedAt ?? latestScan?.startedAt ?? null)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Configured Assertions</p>
                <p className="mt-1 font-mono text-xl font-semibold text-blue-400 tabular-nums">
                  {checks.length}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Recorded Scans</p>
                <p className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
                  {projectScans.length}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl sg-obsidian-card overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-white">
                  Website Preview
                </h2>
                <p className="text-xs text-slate-400">
                  Embedded when permitted by target framing headers
                </p>
              </div>
              <div className="flex items-center gap-2">
                {showIframe && (
                  <button
                    type="button"
                    onClick={() => {
                      setEmbedBlockedByUserOrError(true);
                      setForceEmbedAttempt(false);
                    }}
                    className="rounded-md border border-[#2D3748] px-2.5 py-1 text-xs text-slate-400 hover:text-white transition-colors"
                  >
                    Blocked? Show Fallback
                  </button>
                )}
                {isHttpUrl && (
                  <a
                    href={project.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#2D3748] bg-[#161B26] px-3 py-1.5 text-xs font-medium text-slate-200 hover:text-white transition-colors whitespace-nowrap"
                  >
                    <span>Open in New Tab</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>

            {showIframe ? (
              <div className="relative bg-[#0B0D12] h-[360px]">
                <iframe
                  title={`Preview of ${project.name}`}
                  src={project.url}
                  sandbox="allow-scripts allow-same-origin allow-forms"
                  onError={() => setEmbedBlockedByUserOrError(true)}
                  className="h-full w-full border-0 bg-white"
                />
              </div>
            ) : (
              <div className="flex-1 min-h-[320px] p-8 bg-[#0D1017] flex flex-col items-center justify-center text-center">
                <ShieldAlert className="h-8 w-8 text-slate-400" aria-hidden="true" />
                <h3 className="mt-4 font-display text-base font-semibold text-white">
                  Inline preview restricted for this target
                </h3>
                <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-400">
                  {isExampleDemoDomain
                    ? 'This Demo data entry uses a reserved RFC 2606 .example domain to avoid contacting live third-party servers. Register any real HTTPS website to attempt an inline preview.'
                    : 'Many production websites send X-Frame-Options: DENY or Content-Security-Policy: frame-ancestors to block third-party embedding. SilentGuard respects browser framing rules.'}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  {isHttpUrl && (
                    <a
                      href={project.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition-colors"
                    >
                      Open Website in New Tab
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                  {isHttpUrl && !isExampleDemoDomain && (
                    <button
                      type="button"
                      onClick={() => {
                        setEmbedBlockedByUserOrError(false);
                        setForceEmbedAttempt(true);
                      }}
                      className="rounded-md border border-[#2D3748] px-4 py-2 text-xs font-medium text-slate-300 hover:bg-[#161B26] hover:text-white transition-colors"
                    >
                      Retry Embedded Frame
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-xl sg-obsidian-card p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="font-display text-sm font-semibold text-white">
                  Latest Scan Findings
                </h2>
                {latestScan && latestScan.status === ScanStatus.Completed && (
                  <button
                    type="button"
                    onClick={() =>
                      navigate({ page: 'scan-results', scanId: latestScan.id })
                    }
                    className="text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
                  >
                    All findings
                  </button>
                )}
              </div>

              {latestIsInProgress && latestScan ? (
                <div className="py-10 text-center space-y-3">
                  <Loader2 className="h-6 w-6 text-blue-400 animate-spin mx-auto" aria-hidden="true" />
                  <p className="text-sm font-medium text-white">Scan in progress</p>
                  <p className="text-xs text-slate-400 max-w-xs mx-auto">
                    {latestScan.progress.message} ({latestScan.progress.percent}%)
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      navigate({ page: 'scan-progress', scanId: latestScan.id })
                    }
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    View Scan Progress
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : latestScan?.status === ScanStatus.Failed || latestScan?.status === ScanStatus.Cancelled ? (
                <div className="py-10 text-center space-y-3">
                  <p className="text-sm font-medium text-red-300">
                    Latest scan {latestScan.status}
                  </p>
                  <p className="text-xs text-slate-400 max-w-xs mx-auto">
                    {latestScan.error?.message ?? 'The scan ended without a completed summary.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => void startScanForProject(project)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Run New Scan
                  </button>
                </div>
              ) : !latestScan || !latestSummary ? (
                <div className="py-12 text-center space-y-3">
                  <p className="text-sm text-slate-400">
                    No completed scans yet for {project.name}.
                  </p>
                  <button
                    type="button"
                    onClick={() => void startScanForProject(project)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Run Initial Scan
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-xs leading-relaxed text-slate-300">
                    Checked {latestSummary.pagesChecked} pages and {latestSummary.requestsChecked}{' '}
                    requests in {formatDurationMs(latestSummary.durationMs)} —{' '}
                    {getScanTotalIssues(latestSummary)} issue(s) recorded (
                    {latestSummary.critical} critical, {latestSummary.high} high,{' '}
                    {latestSummary.medium} medium, {latestSummary.low} low).
                  </p>

                  {latestIssues.length === 0 ? (
                    <p className="text-xs text-slate-400 py-4 border-t border-[#1F2735]">
                      No issues recorded in the latest scan.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#1F2735] border-t border-b border-[#1F2735]">
                      {latestIssues.slice(0, 4).map((issue) => (
                        <div key={issue.id} className="py-3 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <SeverityLabel severity={issue.severity} />
                            <span className="font-mono text-[11px] text-slate-500 truncate max-w-[180px]">
                              {issue.pageUrl}
                            </span>
                          </div>
                          <p className="text-xs font-medium text-slate-200 line-clamp-2">
                            {issue.title}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {latestScan && latestScan.status === ScanStatus.Completed && (
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    navigate({ page: 'scan-results', scanId: latestScan.id })
                  }
                  className="sg-press flex-1 inline-flex items-center justify-center gap-2 rounded-md bg-[#161B26] border border-[#2D3748] px-4 py-2 text-xs font-medium text-white hover:bg-[#1C2333] hover:border-slate-500 whitespace-nowrap"
                >
                  Inspect Results
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    navigate({ page: 'diagnostic-report', scanId: latestScan.id })
                  }
                  className="sg-press flex-1 inline-flex items-center justify-center gap-2 rounded-md border border-blue-500/40 bg-blue-600/10 px-4 py-2 text-xs font-medium text-blue-300 hover:bg-blue-600/20 hover:border-blue-400/60 whitespace-nowrap"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Diagnostic Report
                </button>
              </div>
            )}
          </div>
        </section>

        <section
          aria-label="Configured Assertions"
          className="rounded-xl sg-obsidian-card overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-white tabular-nums">
                Configured Assertions ({checks.length}/{MAX_PROJECT_CHECKS})
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Verify required text (<span className="font-mono text-slate-300">text_present</span>) or visible DOM elements (<span className="font-mono text-slate-300">element_visible</span>) on same-origin pages. Assertions on pages that fail to load are marked{' '}
                <span className="font-mono text-slate-300">not_evaluated</span> rather than passed or failed.
              </p>
            </div>
            <button
              type="button"
              disabled={checks.length >= MAX_PROJECT_CHECKS || savingChecks}
              onClick={openAddCheckForm}
              className="sg-press inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Assertion
            </button>
          </div>

          {checkFeedback && (
            <div className="sg-panel-enter mx-6 mt-4 flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-950/25 px-4 py-2 text-xs text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{checkFeedback}</span>
            </div>
          )}

          {checkFormOpen && (
            <form
              onSubmit={(e) => void handleSaveCheckForm(e)}
              noValidate
              className="sg-panel-enter m-6 rounded-lg border border-[#2D3748] bg-[#0D1017] p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-white">
                  {editingIndex !== null ? 'Edit Assertion' : 'New Silent-Failure Assertion'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setCheckFormOpen(false);
                    setEditingIndex(null);
                    setCheckFormError(null);
                  }}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label htmlFor="chk-name" className="block text-xs text-slate-300">
                    Name
                  </label>
                  <input
                    id="chk-name"
                    type="text"
                    value={checkName}
                    onChange={(e) => setCheckName(e.target.value)}
                    placeholder="e.g., Checkout CTA visible"
                    className="w-full rounded-md border border-[#2D3748] bg-[#0B0D12] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="chk-type" className="block text-xs text-slate-300">
                    Type
                  </label>
                  <select
                    id="chk-type"
                    value={checkType}
                    onChange={(e) => setCheckType(e.target.value as ProjectCheckType)}
                    className="w-full rounded-md border border-[#2D3748] bg-[#0B0D12] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value={ProjectCheckType.ElementVisible}>element_visible</option>
                    <option value={ProjectCheckType.TextPresent}>text_present</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="chk-severity" className="block text-xs text-slate-300">
                    Severity
                  </label>
                  <select
                    id="chk-severity"
                    value={checkSeverity}
                    onChange={(e) => setCheckSeverity(e.target.value as IssueSeverity)}
                    className="w-full rounded-md border border-[#2D3748] bg-[#0B0D12] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value={IssueSeverity.Critical}>Critical</option>
                    <option value={IssueSeverity.High}>High</option>
                    <option value={IssueSeverity.Medium}>Medium</option>
                    <option value={IssueSeverity.Low}>Low</option>
                    <option value={IssueSeverity.Info}>Info</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label htmlFor="chk-page-url" className="block text-xs text-slate-300">
                    Same-Origin Page URL (or /path)
                  </label>
                  <input
                    id="chk-page-url"
                    type="text"
                    value={checkPageUrl}
                    onChange={(e) => setCheckPageUrl(e.target.value)}
                    placeholder={project.url}
                    className="w-full rounded-md border border-[#2D3748] bg-[#0B0D12] px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="chk-selector" className="block text-xs text-slate-300">
                    CSS Selector {checkType === ProjectCheckType.ElementVisible ? '(Required)' : '(Optional)'}
                  </label>
                  <input
                    id="chk-selector"
                    type="text"
                    value={checkSelector}
                    onChange={(e) => setCheckSelector(e.target.value)}
                    placeholder='[data-testid="checkout-submit"]'
                    className="w-full rounded-md border border-[#2D3748] bg-[#0B0D12] px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                {checkType === ProjectCheckType.TextPresent && (
                  <div className="space-y-1">
                    <label htmlFor="chk-expected-text" className="block text-xs text-slate-300">
                      Expected Text (Required)
                    </label>
                    <input
                      id="chk-expected-text"
                      type="text"
                      value={checkExpectedText}
                      onChange={(e) => setCheckExpectedText(e.target.value)}
                      placeholder="Order Summary"
                      className="w-full rounded-md border border-[#2D3748] bg-[#0B0D12] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checkEnabled}
                    onChange={(e) => setCheckEnabled(e.target.checked)}
                    className="rounded border-slate-600 bg-[#0B0D12] text-blue-500"
                  />
                  <span>Enabled for future scans</span>
                </label>

                <button
                  type="submit"
                  disabled={savingChecks}
                  className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 transition-colors"
                >
                  {savingChecks
                    ? 'Saving...'
                    : editingIndex !== null
                      ? 'Save Changes'
                      : 'Save Assertion'}
                </button>
              </div>

              {checkFormError && (
                <p role="alert" className="flex items-center gap-1.5 text-xs text-red-400">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {checkFormError}
                </p>
              )}
            </form>
          )}

          {loadingChecks ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading configured assertions...</div>
          ) : checks.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              No silent-failure assertions configured yet. Add a <span className="font-mono text-slate-300">text_present</span> or <span className="font-mono text-slate-300">element_visible</span> check to detect missing content on HTTP 200 pages.
            </div>
          ) : (
            <div className="divide-y divide-[#1F2735]">
              {checks.map((chk, idx) => (
                <div
                  key={chk.id}
                  className="sg-surface-hover px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#161B26]/55"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-white">{chk.name}</span>
                      <SeverityLabel severity={chk.severity} />
                      <span className="font-mono text-[11px] rounded bg-[#0B0D12] border border-[#1F2735] px-2 py-0.5 text-slate-300">
                        {chk.type}
                      </span>
                      {!chk.enabled && (
                        <span className="text-[11px] text-slate-400">(Disabled)</span>
                      )}
                    </div>
                    <div className="font-mono text-xs text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="truncate max-w-md">{chk.pageUrl}</span>
                      {chk.selector && (
                        <span className="text-slate-400">selector: {chk.selector}</span>
                      )}
                      {chk.expectedText && (
                        <span className="text-slate-400">text: &quot;{chk.expectedText}&quot;</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={savingChecks}
                      onClick={() => void handleToggleCheck(idx)}
                      className={`sg-press rounded-md border px-3 py-1.5 text-xs font-medium ${
                        chk.enabled
                          ? 'border-emerald-500/30 bg-emerald-950/20 text-emerald-300 hover:bg-emerald-950/40'
                          : 'border-[#2D3748] bg-[#161B26] text-slate-400 hover:border-slate-500 hover:text-white'
                      }`}
                    >
                      {chk.enabled ? 'Enabled' : 'Disabled'}
                    </button>
                    <button
                      type="button"
                      aria-label={`Edit ${chk.name}`}
                      disabled={savingChecks}
                      onClick={() => openEditCheckForm(idx)}
                      className="sg-press rounded-md border border-[#2D3748] p-2 text-slate-400 hover:bg-[#161B26] hover:border-slate-500 hover:text-white"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${chk.name}`}
                      disabled={savingChecks}
                      onClick={() => void handleRemoveCheck(idx)}
                      className="sg-press rounded-md border border-[#2D3748] p-2 text-slate-400 hover:bg-red-950/40 hover:border-red-500/40 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl sg-obsidian-card overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
            <h2 className="font-display text-base font-semibold text-white tabular-nums">
              Scan History ({projectScans.length})
            </h2>
            {completedScansCount >= 2 && (
              <button
                type="button"
                onClick={() => navigate({ page: 'history', projectId: project.id })}
                className="sg-press text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
              >
                Compare two scans
              </button>
            )}
          </div>

          {projectScans.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              Launch a scan to populate scan history for this website.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#1F2735] text-xs text-slate-400">
                  <tr>
                    <th className="py-3 pl-6 pr-4 font-medium">Scan ID</th>
                    <th className="py-3 px-4 font-medium">Timestamp</th>
                    <th className="py-3 px-4 font-medium">Kind</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Health / Severity</th>
                    <th className="py-3 px-4 font-medium text-right">Duration</th>
                    <th className="py-3 pl-4 pr-6 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1F2735]">
                  {projectScans.map((scan) => {
                    const isActive =
                      scan.status === ScanStatus.Queued || scan.status === ScanStatus.Running;
                    const summary = scan.summary;
                    return (
                      <tr key={scan.id} className="sg-surface-hover hover:bg-[#161B26]/65">
                        <td className="py-4 pl-6 pr-4 font-mono text-xs text-white tabular-nums">
                          {scan.id}
                        </td>
                        <td className="py-4 px-4 font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
                          {formatTimestamp(scan.startedAt)}
                        </td>
                        <td className="py-4 px-4 text-xs text-slate-300 capitalize">
                          {scan.scanKind.replace('_', ' ')}
                        </td>
                        <td className="py-4 px-4">
                          <ScanStatusLabel status={scan.status} />
                        </td>
                        <td className="py-4 px-4 text-right font-mono text-xs tabular-nums text-white">
                          {summary
                            ? summary.healthScore !== null
                              ? `${summary.healthScore}%`
                              : `${summary.critical}C / ${summary.high}H / ${summary.medium}M / ${summary.low}L`
                            : '—'}
                        </td>
                        <td className="py-4 px-4 text-right font-mono text-xs tabular-nums text-slate-300">
                          {formatDurationMs(summary?.durationMs)}
                        </td>
                        <td className="py-4 pl-4 pr-6 text-right whitespace-nowrap space-x-3">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                isActive || scan.status === ScanStatus.Failed || scan.status === ScanStatus.Cancelled
                                  ? { page: 'scan-progress', scanId: scan.id }
                                  : { page: 'scan-results', scanId: scan.id }
                              )
                            }
                            className="sg-press text-xs font-medium text-blue-400 hover:text-blue-300"
                          >
                            {isActive ? 'Progress' : scan.status === ScanStatus.Completed ? 'Results' : 'Details'}
                          </button>
                          {scan.status === ScanStatus.Completed && (
                            <button
                              type="button"
                              onClick={() =>
                                navigate({ page: 'diagnostic-report', scanId: scan.id })
                              }
                              className="sg-press text-xs font-medium text-slate-300 hover:text-white"
                            >
                              Report
                            </button>
                          )}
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
