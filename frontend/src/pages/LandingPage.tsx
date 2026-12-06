import { useState } from 'react';
import {
  ArrowRight,
  Check,
  FileSearch,
  GitCompare,
  Globe,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BrandMark } from '../components/BrandMark';
import { SpotlightCard } from '../components/SpotlightCard';
import {
  ConfidenceLabel,
  DemoDataBadge,
  SeverityLabel,
} from '../components/SeverityLabel';
import { IssueConfidence, IssueSeverity } from '../types/silentguard';

interface SampleDiagnostic {
  id: string;
  tabLabel: string;
  appName: string;
  target: string;
  severity: IssueSeverity;
  confidence: IssueConfidence;
  title: string;
  httpSummary: string;
  expected: string;
  observed: string;
  evidence: string[];
  likelyCause: string;
  recommendations: string[];
  summary: string;
}

const SAMPLE_DIAGNOSTICS: SampleDiagnostic[] = [
  {
    id: 'missing-checkout-button',
    tabLabel: 'Missing Checkout CTA',
    appName: 'Meridian Storefront',
    target: 'https://checkout.meridian-retail.example/cart',
    severity: IssueSeverity.Critical,
    confidence: IssueConfidence.High,
    title: 'Configured assertion failed: checkout submit button not visible on /cart',
    httpSummary: 'HTTP 200 OK · element_visible check failed',
    expected: 'Visible element matching [data-testid="checkout-submit"]',
    observed: '0 matching visible elements after network idle',
    evidence: [
      'GET https://checkout.meridian-retail.example/cart returned HTTP 200 OK.',
      'Configured element_visible assertion for [data-testid="checkout-submit"] failed after page hydration.',
      'Background request GET /api/shipping/rates returned HTTP 503 Service Unavailable during load.',
    ],
    likelyCause:
      'A failed shipping-rate request prevented the checkout action bar from rendering while the page still returned HTTP 200 with no crash screen.',
    recommendations: [
      'Inspect conditional rendering guards around [data-testid="checkout-submit"] when shipping rates fail.',
      'Display a visible retry banner instead of silently hiding the checkout submit action.',
    ],
    summary:
      'Basic status-code checks report green because /cart returns HTTP 200. SilentGuard catches the missing checkout control using your configured element_visible assertion alongside captured XHR failure evidence.',
  },
  {
    id: 'missing-report-table',
    tabLabel: 'Blank Report View',
    appName: 'Northstar Customer Portal',
    target: 'https://portal.northstar-data.example/reports',
    severity: IssueSeverity.High,
    confidence: IssueConfidence.High,
    title: 'Configured assertion failed: usage report table not visible on /reports',
    httpSummary: 'HTTP 200 OK · Browser TypeError captured',
    expected: 'Visible element matching [data-testid="usage-report-table"]',
    observed: 'Table absent from DOM; uncaught TypeError in console',
    evidence: [
      'GET https://portal.northstar-data.example/reports returned HTTP 200 OK.',
      "Console captured uncaught TypeError: Cannot read properties of null (reading 'toFixed') at charts.js:412.",
      'Configured element_visible assertion for [data-testid="usage-report-table"] failed.',
    ],
    likelyCause:
      'An uncaught runtime formatting error interrupted component rendering before the usage report table mounted.',
    recommendations: [
      'Add a null guard in formatValue before invoking .toFixed().',
      'Wrap report widgets in an error boundary so one chart error does not block the entire page.',
    ],
    summary:
      'Combining browser console error capture with configured DOM assertions pinpoints silent blank screens on pages that still return HTTP 200.',
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    index: '01',
    title: 'Register a deployed HTTP/HTTPS URL',
    body: 'Connect any publicly reachable web application URL and optionally configure same-origin text_present or element_visible assertions.',
  },
  {
    index: '02',
    title: 'Run headless browser inspection',
    body: 'SilentGuard launches a browser session to check page availability, internal links, console errors, failed network requests, and load timings.',
  },
  {
    index: '03',
    title: 'Review evidence-grounded diagnostics',
    body: 'Issues are classified by severity, confidence, and status with captured evidence, suggested investigation steps, and limitations.',
  },
  {
    index: '04',
    title: 'Compare scans across releases',
    body: 'Diff a follow-up scan against any baseline scan to identify newly detected issues, resolved bugs, persistent defects, and load-time changes.',
  },
];

export function LandingPage() {
  const { navigate } = useApp();
  const [selectedSampleId, setSelectedSampleId] = useState<string>(SAMPLE_DIAGNOSTICS[0].id);

  const activeSample =
    SAMPLE_DIAGNOSTICS.find((s) => s.id === selectedSampleId) ?? SAMPLE_DIAGNOSTICS[0];

  return (
    <div className="min-h-screen bg-[#090A0F] text-[#F8FAFC]">
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#090A0F]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 text-base font-display font-bold tracking-[-0.025em] text-[#F8FAFC] whitespace-nowrap shrink-0"
          >
            <BrandMark size={24} />
            <span>SilentGuard</span>
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300"
          >
            <a
              href="#how-it-works"
              className="sg-surface-hover hover:text-[#F8FAFC] whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#features"
              className="sg-surface-hover hover:text-[#F8FAFC] whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#diagnostic-sample"
              className="sg-surface-hover hover:text-[#F8FAFC] whitespace-nowrap shrink-0"
            >
              Diagnostic Sample
            </a>
            <button
              type="button"
              onClick={() => navigate({ page: 'dashboard' })}
              className="sg-press hover:text-[#F8FAFC] whitespace-nowrap shrink-0"
            >
              Dashboard
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => navigate({ page: 'dashboard' })}
              className="sg-press inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-[#F8FAFC] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] hover:bg-blue-500 whitespace-nowrap shrink-0"
            >
              Get Started
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="relative overflow-hidden border-b border-white/[0.08]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_65%_55%_at_50%_-10%,rgba(59,130,246,0.16),transparent)]"
          />
          <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-16 sm:py-20 lg:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center">
                <p className="text-sm font-medium text-blue-400 mb-4">
                  On-Demand Web Reliability &amp; Silent Failure Inspection
                </p>
                <h1 className="font-display text-[clamp(2.25rem,4.2vw,3.5rem)] font-bold leading-[1.08] tracking-[-0.03em] text-[#F8FAFC]">
                  Find the failures your application doesn&apos;t report.
                </h1>
                <p className="mt-6 text-base sm:text-lg leading-relaxed text-[#94A3B8] max-w-xl">
                  SilentGuard scans deployed public web applications for availability issues,
                  broken internal links, browser console errors, failed network requests, slow
                  page loads, and silent UI failures caught by configured DOM assertions.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'dashboard' })}
                    className="sg-press inline-flex items-center gap-2 rounded-md bg-blue-600 px-5 py-3 text-sm font-semibold text-[#F8FAFC] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] hover:bg-blue-500 whitespace-nowrap"
                  >
                    <span>Get Started</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'add-website' })}
                    className="sg-press inline-flex items-center gap-2 rounded-md border border-white/[0.1] bg-[#11131A] px-5 py-3 text-sm font-medium text-[#F8FAFC] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:bg-[#171A24] hover:border-white/[0.18] whitespace-nowrap"
                  >
                    Register a Website
                  </button>
                </div>

                <div className="mt-8 pt-6 border-t border-white/[0.08] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-[#94A3B8]">
                  <span>Read-only — never edits code</span>
                  <span>Evidence-backed diagnostics</span>
                  <span>Baseline vs. follow-up diffs</span>
                </div>
              </div>

              <div className="lg:col-span-6 flex">
                <SpotlightCard className="w-full p-6 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-medium text-[#94A3B8]">
                            Example Silent-Failure Check
                          </p>
                          <DemoDataBadge />
                        </div>
                        <p className="mt-1 font-mono text-sm text-[#F8FAFC]">
                          GET /cart · element_visible
                        </p>
                      </div>
                      <SeverityLabel severity={IssueSeverity.Critical} />
                    </div>

                    <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="rounded-lg bg-[#090A0F] border border-white/[0.08] p-4">
                        <p className="text-xs text-[#94A3B8]">Standard HTTP Check</p>
                        <p className="mt-2 font-mono text-lg font-semibold text-emerald-400 tabular-nums">
                          200 OK
                        </p>
                        <p className="mt-2 text-xs text-[#94A3B8] leading-relaxed">
                          Reports healthy because the HTML document returned status 200.
                        </p>
                      </div>
                      <div className="rounded-lg bg-[#090A0F] border border-red-500/30 p-4">
                        <p className="text-xs text-red-300">SilentGuard Assertion</p>
                        <p className="mt-2 font-mono text-lg font-semibold text-red-400">
                          Element missing
                        </p>
                        <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                          Configured selector [data-testid=&quot;checkout-submit&quot;] was not visible.
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 rounded-lg bg-[#090A0F] border border-white/[0.08] p-4 font-mono text-xs leading-relaxed text-slate-300 overflow-x-auto">
                      <div className="text-[#94A3B8] mb-1.5">Captured Scan Evidence</div>
                      <pre className="whitespace-pre-wrap">
{`{
  "type": "assertion_check",
  "httpStatus": 200,
  "selector": "[data-testid=\\"checkout-submit\\"]",
  "expected": "visible element",
  "observed": "0 matching visible elements"
}`}
                      </pre>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-white/[0.08] flex items-center justify-between gap-4 text-xs">
                    <span className="text-[#94A3B8]">
                      Demo data · Read-only browser verification
                    </span>
                    <a
                      href="#diagnostic-sample"
                      className="sg-press font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
                    >
                      Inspect full sample
                    </a>
                  </div>
                </SpotlightCard>
              </div>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="border-b border-white/[0.08] py-16 lg:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-blue-400">How It Works</p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-[#F8FAFC]">
                Structured verification from public URLs to release diffs
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[#94A3B8] leading-relaxed">
                Each on-demand scan progresses through explicit browser inspection stages and
                never reports a check as passed until observed evidence is recorded.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {HOW_IT_WORKS_STEPS.map((step) => (
                <div
                  key={step.index}
                  className="sg-obsidian-card sg-card-interactive hover:-translate-y-0.5 rounded-xl p-6 flex flex-col justify-between"
                >
                  <div>
                    <span className="font-mono text-sm font-semibold text-blue-400 tabular-nums">
                      {step.index}.
                    </span>
                    <h3 className="mt-3 font-display text-base font-semibold text-[#F8FAFC]">
                      {step.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#94A3B8]">{step.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="features" className="border-b border-white/[0.08] py-16 lg:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-blue-400">Key Capabilities</p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-[#F8FAFC]">
                Built to expose failures basic uptime pings miss
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-6 gap-5">
              <div className="md:col-span-4 sg-obsidian-card rounded-xl p-6 sm:p-7">
                <Globe className="h-5 w-5 text-blue-400" aria-hidden="true" />
                <h3 className="mt-4 font-display text-lg font-semibold text-[#F8FAFC]">
                  Observable page, link, network, and browser-error inspection
                </h3>
                <p className="mt-2 text-sm text-slate-300 leading-relaxed max-w-2xl">
                  Crawls publicly reachable routes in a headless browser to detect unreachable
                  pages, broken internal links, uncaught JavaScript errors, failed API HTTP
                  responses, and degraded page load durations.
                </p>
                <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 border-t border-white/[0.08] text-xs text-[#94A3B8]">
                  <div>
                    <p className="font-medium text-[#F8FAFC]">Availability &amp; Links</p>
                    <p className="mt-1">Page load failures, navigation issues, and broken internal links.</p>
                  </div>
                  <div>
                    <p className="font-medium text-[#F8FAFC]">Browser &amp; API Errors</p>
                    <p className="mt-1">Uncaught console exceptions and failing XHR/Fetch responses.</p>
                  </div>
                  <div>
                    <p className="font-medium text-[#F8FAFC]">Load Performance</p>
                    <p className="mt-1">Measured load durations compared across baseline and follow-up scans.</p>
                  </div>
                </div>
              </div>

              <div className="md:col-span-2 sg-obsidian-card rounded-xl p-6 sm:p-7 flex flex-col justify-between">
                <div>
                  <Terminal className="h-5 w-5 text-blue-400" aria-hidden="true" />
                  <h3 className="mt-4 font-display text-lg font-semibold text-[#F8FAFC]">
                    Configured DOM assertions
                  </h3>
                  <p className="mt-2 text-sm text-[#94A3B8] leading-relaxed">
                    Define up to 20 same-origin <code className="font-mono text-slate-300">text_present</code> or{' '}
                    <code className="font-mono text-slate-300">element_visible</code> checks per project to catch missing UI controls or blank states on HTTP 200 pages.
                  </p>
                </div>
                <p className="mt-5 text-xs text-[#94A3B8]">
                  Checks targeting pages that fail to load are marked <span className="font-mono">not_evaluated</span>.
                </p>
              </div>

              <div className="md:col-span-3 sg-obsidian-card rounded-xl p-6 sm:p-7">
                <FileSearch className="h-5 w-5 text-blue-400" aria-hidden="true" />
                <h3 className="mt-4 font-display text-lg font-semibold text-[#F8FAFC]">
                  Evidence-grounded diagnostic reports
                </h3>
                <p className="mt-2 text-sm text-[#94A3B8] leading-relaxed">
                  Summarizes captured findings, likely causes with confidence levels, recommended
                  investigation steps, and explicit inspection limitations without inventing
                  unverified failures.
                </p>
              </div>

              <div className="md:col-span-3 sg-obsidian-card rounded-xl p-6 sm:p-7">
                <GitCompare className="h-5 w-5 text-blue-400" aria-hidden="true" />
                <h3 className="mt-4 font-display text-lg font-semibold text-[#F8FAFC]">
                  Release scan comparison
                </h3>
                <p className="mt-2 text-sm text-[#94A3B8] leading-relaxed">
                  Compare a follow-up scan against a baseline scan to isolate newly detected
                  issues, resolved findings, persistent defects, and load-time deltas.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="border-b border-white/[0.08] py-16 lg:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5">
                <p className="text-sm font-medium text-blue-400">Why SilentGuard</p>
                <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-[#F8FAFC]">
                  Honest scope boundaries and read-only safety
                </h2>
                <p className="mt-4 text-sm sm:text-base text-[#94A3B8] leading-relaxed">
                  Reliability tools earn developer trust by stating clearly what was inspected,
                  what could not be evaluated, and never mutating application code.
                </p>
              </div>

              <div className="lg:col-span-7 divide-y divide-white/[0.08] rounded-xl sg-obsidian-card">
                <div className="p-6 flex items-start gap-4">
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                      Inspects, detects, and recommends — never edits your source code
                    </h3>
                    <p className="mt-1.5 text-sm text-[#94A3B8] leading-relaxed">
                      SilentGuard operates strictly in read-only diagnostic mode. Engineers retain
                      full ownership of every code change and deployment.
                    </p>
                  </div>
                </div>
                <div className="p-6 flex items-start gap-4">
                  <Check className="mt-0.5 h-5 w-5 shrink-0 text-blue-400" aria-hidden="true" />
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                      Explicit confidence levels and issue lifecycle tracking
                    </h3>
                    <p className="mt-1.5 text-sm text-[#94A3B8] leading-relaxed">
                      Every finding carries severity, confidence (<code className="font-mono text-slate-300">high</code>,{' '}
                      <code className="font-mono text-slate-300">medium</code>,{' '}
                      <code className="font-mono text-slate-300">low</code>), and lifecycle status (
                      <code className="font-mono text-slate-300">new</code>,{' '}
                      <code className="font-mono text-slate-300">persistent</code>,{' '}
                      <code className="font-mono text-slate-300">resolved</code>) anchored to captured evidence.
                    </p>
                  </div>
                </div>
                <div className="p-6 flex items-start gap-4">
                  <Check className="mt-0.5 h-5 w-5 shrink-0 text-blue-400" aria-hidden="true" />
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                      Transparent public-URL inspection scope
                    </h3>
                    <p className="mt-1.5 text-sm text-[#94A3B8] leading-relaxed">
                      Scans inspect externally reachable HTTP/HTTPS pages and configured DOM
                      assertions without claiming private database or source-code access.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="diagnostic-sample" className="border-b border-white/[0.08] py-16 lg:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-blue-400">Example Diagnostic Report</p>
                  <DemoDataBadge />
                </div>
                <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-[#F8FAFC]">
                  Actionable technical evidence, explained clearly
                </h2>
              </div>

              <div
                role="tablist"
                aria-label="Diagnostic report examples"
                className="inline-flex rounded-lg border border-white/[0.08] bg-[#11131A] p-1 self-start sm:self-auto"
              >
                {SAMPLE_DIAGNOSTICS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    role="tab"
                    aria-selected={activeSample.id === sample.id}
                    onClick={() => setSelectedSampleId(sample.id)}
                    className={`sg-press rounded-md px-4 py-2 text-xs font-medium whitespace-nowrap ${
                      activeSample.id === sample.id
                        ? 'bg-blue-600 text-[#F8FAFC]'
                        : 'text-[#94A3B8] hover:bg-[#171A24] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {sample.tabLabel}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-8 rounded-xl sg-obsidian-card overflow-hidden">
              <div className="p-6 border-b border-white/[0.08] flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#94A3B8]">
                    <span>{activeSample.appName}</span>
                    <DemoDataBadge />
                    <span aria-hidden="true">·</span>
                    <SeverityLabel severity={activeSample.severity} />
                    <span aria-hidden="true">·</span>
                    <ConfidenceLabel confidence={activeSample.confidence} />
                  </div>
                  <h3 className="font-display text-lg font-semibold text-[#F8FAFC]">
                    {activeSample.title}
                  </h3>
                  <p className="font-mono text-xs text-[#94A3B8]">
                    {activeSample.target} · {activeSample.httpSummary}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => navigate({ page: 'dashboard' })}
                  className="sg-press inline-flex items-center gap-2 rounded-md border border-white/[0.1] bg-[#171A24] px-4 py-2 text-xs font-medium text-[#F8FAFC] hover:bg-[#1E2230] hover:border-white/[0.18] whitespace-nowrap self-start md:self-center"
                >
                  Explore Interactive Demo
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08]">
                <div className="lg:col-span-7 p-6 space-y-5">
                  <div>
                    <h4 className="text-xs font-semibold text-slate-300 mb-2">
                      Expected vs. Observed Outcome
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-xs">
                      <div className="rounded-md bg-[#090A0F] border border-white/[0.08] p-3">
                        <span className="block text-[#94A3B8] mb-1">Expected</span>
                        <span className="text-emerald-400">{activeSample.expected}</span>
                      </div>
                      <div className="rounded-md bg-[#090A0F] border border-white/[0.08] p-3">
                        <span className="block text-[#94A3B8] mb-1">Observed</span>
                        <span className="text-red-400">{activeSample.observed}</span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold text-slate-300 mb-2">
                      Captured Technical Evidence
                    </h4>
                    <ul className="space-y-2 text-xs font-mono text-slate-300 bg-[#090A0F] border border-white/[0.08] rounded-md p-4">
                      {activeSample.evidence.map((line) => (
                        <li key={line} className="leading-relaxed">
                          • {line}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="lg:col-span-5 p-6 space-y-5">
                  <div>
                    <h4 className="text-xs font-semibold text-blue-400 mb-1.5">
                      Diagnostic Explanation
                    </h4>
                    <p className="text-sm leading-relaxed text-slate-300">
                      {activeSample.summary}
                    </p>
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold text-slate-300 mb-1.5">Likely Cause</h4>
                    <p className="text-sm leading-relaxed text-[#94A3B8]">
                      {activeSample.likelyCause}
                    </p>
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold text-slate-300 mb-1.5">
                      Recommended Investigation
                    </h4>
                    <ul className="space-y-1.5 text-sm text-slate-300">
                      {activeSample.recommendations.map((rec) => (
                        <li key={rec} className="leading-relaxed">
                          — {rec}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="py-16 lg:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-[#F8FAFC]">
                Ready to inspect your deployed websites?
              </h2>
              <p className="mt-2 text-sm sm:text-base text-[#94A3B8]">
                Explore the interactive Demo Mode workspace or connect your SilentGuard REST API
                via <span className="font-mono text-slate-300">VITE_API_BASE_URL</span>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate({ page: 'dashboard' })}
              className="sg-press inline-flex items-center gap-2 rounded-md bg-blue-600 px-6 py-3 text-sm font-semibold text-[#F8FAFC] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] hover:bg-blue-500 whitespace-nowrap self-start md:self-auto"
            >
              <span>Open SilentGuard Dashboard</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/[0.08] bg-[#07080C]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 text-xs text-[#94A3B8]">
          <div className="flex items-center gap-2.5">
            <BrandMark size={20} />
            <span className="font-display text-sm font-semibold text-[#F8FAFC]">SilentGuard</span>
            <span aria-hidden="true">·</span>
            <span>Read-only web reliability &amp; silent-failure diagnostics</span>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={() => navigate({ page: 'dashboard' })}
              className="sg-press hover:text-[#F8FAFC]"
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: 'add-website' })}
              className="sg-press hover:text-[#F8FAFC]"
            >
              Add Website
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: 'history' })}
              className="sg-press hover:text-[#F8FAFC]"
            >
              Scan Comparison
            </button>
            <span className="text-[#94A3B8]">© {new Date().getFullYear()} SilentGuard</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
