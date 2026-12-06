import React, { useState } from 'react';
import { AlertCircle, Info, Plus, Shield, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { WorkspaceLayout } from '../components/WorkspaceLayout';
import {
  IssueSeverity,
  ProjectCheckInput,
  ProjectCheckType,
} from '../types/silentguard';
import {
  MAX_PROJECT_CHECKS,
  validateProjectCheck,
  validateProjectName,
  validateProjectUrl,
} from '../utils/validators';

export function AddWebsitePage() {
  const { registerProject, startScanForProject, navigate } = useApp();

  const [projectName, setProjectName] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [urlWarning, setUrlWarning] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [showAssertionsBuilder, setShowAssertionsBuilder] = useState(false);
  const [draftChecks, setDraftChecks] = useState<ProjectCheckInput[]>([]);
  const [checkName, setCheckName] = useState('');
  const [checkType, setCheckType] = useState<ProjectCheckType>(ProjectCheckType.ElementVisible);
  const [checkPageUrl, setCheckPageUrl] = useState('');
  const [checkSelector, setCheckSelector] = useState('');
  const [checkExpectedText, setCheckExpectedText] = useState('');
  const [checkSeverity, setCheckSeverity] = useState<IssueSeverity>(IssueSeverity.High);
  const [checkError, setCheckError] = useState<string | null>(null);

  const handleUrlBlur = () => {
    if (!websiteUrl.trim()) {
      setUrlError(null);
      setUrlWarning(null);
      return;
    }
    const res = validateProjectUrl(websiteUrl);
    setUrlError(res.valid ? null : (res.error ?? 'Invalid URL'));
    setUrlWarning(res.warning ?? null);
  };

  const handleAddDraftCheck = () => {
    const urlCheck = validateProjectUrl(websiteUrl);
    if (!urlCheck.valid || !urlCheck.normalizedValue) {
      setCheckError('Enter a valid Deployed Website URL above before adding assertions.');
      return;
    }
    if (draftChecks.length >= MAX_PROJECT_CHECKS) {
      setCheckError(`Maximum of ${MAX_PROJECT_CHECKS} assertions per project reached.`);
      return;
    }

    const validation = validateProjectCheck(
      {
        name: checkName,
        type: checkType,
        pageUrl: checkPageUrl.trim() || urlCheck.normalizedValue,
        selector: checkSelector,
        expectedText: checkExpectedText,
        severity: checkSeverity,
        enabled: true,
      },
      urlCheck.normalizedValue
    );

    if (!validation.valid || !validation.normalizedCheck) {
      setCheckError(validation.error ?? 'Invalid assertion configuration.');
      return;
    }

    setDraftChecks((prev) => [...prev, validation.normalizedCheck!]);
    setCheckName('');
    setCheckPageUrl('');
    setCheckSelector('');
    setCheckExpectedText('');
    setCheckError(null);
  };

  const handleSubmit = async (e: React.FormEvent, startImmediately: boolean) => {
    e.preventDefault();
    const nameCheck = validateProjectName(projectName);
    const urlCheck = validateProjectUrl(websiteUrl);

    setNameError(nameCheck.valid ? null : (nameCheck.error ?? 'Invalid project name'));
    setUrlError(urlCheck.valid ? null : (urlCheck.error ?? 'Invalid URL'));
    setUrlWarning(urlCheck.warning ?? null);

    if (
      !nameCheck.valid ||
      !urlCheck.valid ||
      !urlCheck.normalizedValue ||
      !nameCheck.normalizedValue
    ) {
      return;
    }

    // Re-validate any staged assertions against the final normalized URL origin.
    const validatedChecks: ProjectCheckInput[] = [];
    for (const chk of draftChecks) {
      const res = validateProjectCheck(chk, urlCheck.normalizedValue);
      if (!res.valid || !res.normalizedCheck) {
        setCheckError(
          `Assertion "${chk.name}" is invalid for ${urlCheck.normalizedValue}: ${res.error ?? 'origin mismatch'}`
        );
        return;
      }
      validatedChecks.push(res.normalizedCheck);
    }

    setSubmitting(true);
    try {
      const created = await registerProject(
        {
          name: nameCheck.normalizedValue,
          url: urlCheck.normalizedValue,
        },
        validatedChecks.length > 0 ? validatedChecks : undefined
      );

      if (!created) return;

      if (startImmediately) {
        await startScanForProject(created);
      } else {
        navigate({ page: 'project-details', projectId: created.id });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <WorkspaceLayout breadcrumbs={['SilentGuard', 'Add Website']}>
      <div className="max-w-4xl space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-[-0.03em] text-[#F8FAFC]">
            Register a Website
          </h1>
          <p className="mt-1.5 text-sm text-[#94A3B8] leading-relaxed">
            Register a publicly reachable HTTP/HTTPS website URL for on-demand browser reliability
            scanning, and optionally attach silent-failure DOM assertions.
          </p>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e, false)}
          noValidate
          className="rounded-xl sg-obsidian-card p-6 sm:p-8 space-y-6"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-2">
              <label htmlFor="project-name-input" className="block text-xs font-medium text-slate-200">
                Project Name
              </label>
              <input
                id="project-name-input"
                type="text"
                value={projectName}
                onChange={(e) => {
                  setProjectName(e.target.value);
                  if (nameError) setNameError(null);
                }}
                placeholder="e.g., Acme Storefront"
                className="sg-surface-hover w-full rounded-md border border-white/[0.1] bg-[#090A0F] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-slate-500 hover:border-white/[0.18] focus:border-blue-500 focus:outline-none"
              />
              {nameError && (
                <p role="alert" className="flex items-center gap-1.5 text-xs text-red-400">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {nameError}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label htmlFor="website-url-input" className="block text-xs font-medium text-slate-200">
                Deployed Website URL
              </label>
              <input
                id="website-url-input"
                type="url"
                value={websiteUrl}
                onChange={(e) => {
                  setWebsiteUrl(e.target.value);
                  if (urlError) setUrlError(null);
                }}
                onBlur={handleUrlBlur}
                placeholder="https://app.example.com"
                className="sg-surface-hover w-full rounded-md border border-white/[0.1] bg-[#090A0F] px-3.5 py-2.5 font-mono text-sm text-[#F8FAFC] placeholder:text-slate-500 hover:border-white/[0.18] focus:border-blue-500 focus:outline-none"
              />
              {urlError && (
                <p role="alert" className="flex items-center gap-1.5 text-xs text-red-400">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {urlError}
                </p>
              )}
              {!urlError && urlWarning && (
                <p className="flex items-start gap-1.5 text-xs text-amber-300">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {urlWarning}
                </p>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-[#1F2735] bg-[#0D1017] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-semibold text-slate-200 tabular-nums">
                  Optional Silent-Failure Assertions ({draftChecks.length}/{MAX_PROJECT_CHECKS})
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Verify expected text or visible DOM elements on same-origin pages (you can also manage these later on the website details page).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAssertionsBuilder((prev) => !prev)}
                className="sg-press rounded-md border border-[#2D3748] bg-[#161B26] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#1C2230] hover:border-slate-500 whitespace-nowrap"
              >
                {showAssertionsBuilder ? 'Hide Assertion Form' : 'Add Assertions'}
              </button>
            </div>

            {showAssertionsBuilder && (
              <div className="sg-panel-enter pt-3 border-t border-[#1F2735] space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="init-check-name" className="block text-[11px] text-slate-400">
                      Assertion Name
                    </label>
                    <input
                      id="init-check-name"
                      type="text"
                      value={checkName}
                      onChange={(e) => setCheckName(e.target.value)}
                      placeholder="e.g., Checkout CTA visible"
                      className="w-full rounded-md border border-[#2D3748] bg-[#0B0D12] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="init-check-type" className="block text-[11px] text-slate-400">
                      Check Type
                    </label>
                    <select
                      id="init-check-type"
                      value={checkType}
                      onChange={(e) => setCheckType(e.target.value as ProjectCheckType)}
                      className="w-full rounded-md border border-[#2D3748] bg-[#0B0D12] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                    >
                      <option value={ProjectCheckType.ElementVisible}>element_visible</option>
                      <option value={ProjectCheckType.TextPresent}>text_present</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="init-check-severity" className="block text-[11px] text-slate-400">
                      Severity
                    </label>
                    <select
                      id="init-check-severity"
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

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="init-check-page" className="block text-[11px] text-slate-400">
                      Same-Origin Page URL or Path
                    </label>
                    <input
                      id="init-check-page"
                      type="text"
                      value={checkPageUrl}
                      onChange={(e) => setCheckPageUrl(e.target.value)}
                      placeholder="/cart or full same-origin URL"
                      className="w-full rounded-md border border-[#2D3748] bg-[#0B0D12] px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="init-check-selector" className="block text-[11px] text-slate-400">
                      CSS Selector {checkType === ProjectCheckType.ElementVisible ? '(Required)' : '(Optional)'}
                    </label>
                    <input
                      id="init-check-selector"
                      type="text"
                      value={checkSelector}
                      onChange={(e) => setCheckSelector(e.target.value)}
                      placeholder='[data-testid="submit"]'
                      className="w-full rounded-md border border-[#2D3748] bg-[#0B0D12] px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  {checkType === ProjectCheckType.TextPresent && (
                    <div className="space-y-1">
                      <label htmlFor="init-check-text" className="block text-[11px] text-slate-400">
                        Expected Text (Required)
                      </label>
                      <input
                        id="init-check-text"
                        type="text"
                        value={checkExpectedText}
                        onChange={(e) => setCheckExpectedText(e.target.value)}
                        placeholder="Order Summary"
                        className="w-full rounded-md border border-[#2D3748] bg-[#0B0D12] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                {checkError && (
                  <p role="alert" className="flex items-center gap-1.5 text-xs text-red-400">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {checkError}
                  </p>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleAddDraftCheck}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#2D3748] bg-[#161B26] px-3 py-1.5 text-xs font-medium text-blue-300 hover:bg-slate-800 hover:text-white transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Stage Assertion
                  </button>
                </div>
              </div>
            )}

            {draftChecks.length > 0 && (
              <ul className="divide-y divide-[#1F2735] border-t border-[#1F2735] pt-2">
                {draftChecks.map((chk, idx) => (
                  <li
                    key={`${chk.name}-${idx}`}
                    className="py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-white">{chk.name}</span>
                      <span className="mx-2 text-slate-600">·</span>
                      <span className="font-mono text-slate-400">{chk.type}</span>
                      <span className="mx-2 text-slate-600">·</span>
                      <span className="font-mono text-slate-500 truncate">{chk.pageUrl}</span>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${chk.name}`}
                      onClick={() =>
                        setDraftChecks((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-slate-400 hover:text-red-400 p-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-lg border border-[#1F2735] bg-[#0D1017] p-4 flex items-start gap-3 text-xs text-slate-400">
            <Shield className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" aria-hidden="true" />
            <div className="space-y-1 leading-relaxed">
              <p className="font-medium text-slate-200">
                What a public URL scan covers
              </p>
              <p>
                SilentGuard performs read-only browser inspections of publicly accessible HTTP/HTTPS
                pages: availability, navigation, internal links, browser console errors, network/API
                request failures, load timings, and your configured same-origin DOM assertions.
                Assertions on pages that fail to load are marked{' '}
                <span className="font-mono text-slate-300">not_evaluated</span>. SilentGuard never
                accesses private databases or modifies source code.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate({ page: 'dashboard' })}
              className="sg-press rounded-md border border-[#2D3748] px-4 py-2 text-xs font-medium text-slate-300 hover:bg-[#161B26] hover:border-slate-500 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="sg-press rounded-md border border-[#2D3748] bg-[#161B26] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1C2230] hover:border-slate-500 disabled:opacity-50"
            >
              Save Website
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={(e) => void handleSubmit(e, true)}
              className="sg-press rounded-md bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              Save &amp; Start Scan
            </button>
          </div>
        </form>
      </div>
    </WorkspaceLayout>
  );
}
