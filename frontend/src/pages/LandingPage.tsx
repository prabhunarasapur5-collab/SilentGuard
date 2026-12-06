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
    <div className="min-h-screen bg-[#0B0D12] text-[#E6EAF2]">
      <header className="sticky top-0 z-40 border-b border-[#1F2735] bg-[#0B0D12]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 text-base font-display font-bold tracking-tight text-white whitespace-nowrap shrink-0"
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
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#features"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#diagnostic-sample"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Diagnostic Sample
            </a>
            <button
              type="button"
              onClick={() => navigate({ page: 'dashboard' })}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Dashboard
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => navigate({ page: 'dashboard' })}
              className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              Get Started
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="relative overflow-hidden border-b border-[#1F2735]">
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
                <h1 className="font-display text-[clamp(2.25rem,4.2vw,3.5rem)] font-bold leading-[1.1] tracking-tight text-white">
                  Find the failures your application doesn&apos;t report.
                </h1>
                <p className="mt-6 text-base sm:text-lg leading-relaxed text-slate-300 max-w-xl">
                  SilentGuard scans deployed public web applications for availability issues,
                  broken internal links, browser console errors, failed network requests, slow
                  page loads, and silent UI failures caught by configured DOM assertions.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'dashboard' })}
                    className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-500 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                  >
                    <span>Get Started</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'add-website' })}
                    className="inline-flex items-center gap-2 rounded-md border border-[#2D3748] bg-[#11151D] px-5 py-3 text-sm font-medium text-slate-200 hover:bg-[#161B26] hover:text-white transition-colors whitespace-nowrap"
                  >
                    Register a Website
                  </button>
                </div>

                <div className="mt-8 pt-6 border-t border-[#1F2735] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-400">
                  <span>Read-only — never edits code</span>
                  <span>Evidence-backed diagnostics</span>
                  <span>Baseline vs. follow-up diffs</span>
                </div>
              </div>

              <div className="lg:col-span-6 flex">
                <div className="w-full rounded-xl border border-[#1F2735] bg-[#11151D] p-6 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#1F2735]">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-medium text-slate-400">
                            Example Silent-Failure Check
                          </p>
                          <DemoDataBadge />
                        </div>
                        <p className="mt-1 font-mono text-sm text-white">
                          GET /cart · element_visible
                        </p>
                      </div>
                      <SeverityLabel severity={IssueSeverity.Critical} />
                    </div>

                    <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="rounded-lg bg-[#0D1017] border border-[#1F2735] p-4">
                        <p className="text-xs text-slate-400">Standard HTTP Check</p>
                        <p className="mt-2 font-mono text-lg font-semibold text-emerald-400 tabular-nums">
                          200 OK
                        </p>
                        <p className="mt-2 text-xs text-slate-400 leading-relaxed">
                          Reports healthy because the HTML document returned status 200.
                        </p>
                      </div>
                      <div className="rounded-lg bg-[#0D1017] border border-red-500/30 p-4">
                        <p className="text-xs text-red-300">SilentGuard Assertion</p>
                        <p className="mt-2 font-mono text-lg font-semibold text-red-400">
                          Element missing
                        </p>
                        <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                          Configured selector [data-testid=&quot;checkout-submit&quot;] was not visible.
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 rounded-lg bg-[#0B0D12] border border-[#1F2735] p-4 font-mono text-xs leading-relaxed text-slate-300 overflow-x-auto">
                      <div className="text-slate-500 mb-1.5">Captured Scan Evidence</div>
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

                  <div className="mt-5 pt-4 border-t border-[#1F2735] flex items-center justify-between gap-4 text-xs">
                    <span className="text-slate-400">
                      Demo data · Read-only browser verification
                    </span>
                    <a
                      href="#diagnostic-sample"
                      className="font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
                    >
                      Inspect full sample
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="border-b border-[#1F2735] py-16 lg:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-blue-400">How It Works</p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Structured verification from public URLs to release diffs
              </h2>
              <p className="mt-3 text-sm sm:text-base text-slate-400 leading-relaxed">
                Each on-demand scan progresses through explicit browser inspection stages and
                never reports a check as passed until observed evidence is recorded.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {HOW_IT_WORKS_STEPS.map((step) => (
                <div
                  key={step.index}
                  className="rounded-xl border border-[#1F2735] bg-[#11151D] p-6 flex flex-col justify-between"
                >
                  <div>
                    <span className="font-mono text-sm font-semibold text-blue-400 tabular-nums">
                      {step.index}.
                    </span>
                    <h3 className="mt-3 font-display text-base font-semibold text-white">
                      {step.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-400">{step.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="features" className="border-b border-[#1F2735] py-16 lg:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-blue-400">Key Capabilities</p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Built to expose failures basic uptime pings miss
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-6 gap-5">
              <div className="md:col-span-4 rounded-xl border border-[#1F2735] bg-[#11151D] p-6 sm:p-7">
                <Globe className="h-5 w-5 text-blue-400" aria-hidden="true" />
                <h3 className="mt-4 font-display text-lg font-semibold text-white">
                  Observable page, link, network, and browser-error inspection
                </h3>
                <p className="mt-2 text-sm text-slate-300 leading-relaxed max-w-2xl">
                  Crawls publicly reachable routes in a headless browser to detect unreachable
                  pages, broken internal links, uncaught JavaScript errors, failed API HTTP
                  responses, and degraded page load durations.
                </p>
                <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 border-t border-[#1F2735] text-xs text-slate-400">
                  <div>
                    <p className="font-medium text-slate-200">Availability &amp; Links</p>
                    <p className="mt-1">Page load failures, navigation issues, and broken internal links.</p>
                  </div>
                  <div>
                    <p className="font-medium text-slate-200">Browser &amp; API Errors</p>
                    <p className="mt-1">Uncaught console exceptions and failing XHR/Fetch responses.</p>
                  </div>
                  <div>
                    <p className="font-medium text-slate-200">Load Performance</p>
                    <p className="mt-1">Measured load durations compared across baseline and follow-up scans.</p>
                  </div>
                </div>
              </div>

              <div className="md:col-span-2 rounded-xl border border-[#1F2735] bg-[#11151D] p-6 sm:p-7 flex flex-col justify-between">
                <div>
                  <Terminal className="h-5 w-5 text-blue-400" aria-hidden="true" />
                  <h3 className="mt-4 font-display text-lg font-semibold text-white">
                    Configured DOM assertions
                  </h3>
                  <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                    Define up to 20 same-origin <code className="font-mono text-slate-300">text_present</code> or{' '}
                    <code className="font-mono text-slate-300">element_visible</code> checks per project to catch missing UI controls or blank states on HTTP 200 pages.
                  </p>
                </div>
                <p className="mt-5 text-xs text-slate-500">
                  Checks targeting pages that fail to load are marked <span className="font-mono">not_evaluated</span>.
                </p>
              </div>

              <div className="md:col-span-3 rounded-xl border border-[#1F2735] bg-[#11151D] p-6 sm:p-7">
                <FileSearch className="h-5 w-5 text-blue-400" aria-hidden="true" />
                <h3 className="mt-4 font-display text-lg font-semibold text-white">
                  Evidence-grounded diagnostic reports
                </h3>
                <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                  Summarizes captured findings, likely causes with confidence levels, recommended
                  investigation steps, and explicit inspection limitations without inventing
                  unverified failures.
                </p>
              </div>

              <div className="md:col-span-3 rounded-xl border border-[#1F2735] bg-[#11151D] p-6 sm:p-7">
                <GitCompare className="h-5 w-5 text-blue-400" aria-hidden="true" />
                <h3 className="mt-4 font-display text-lg font-semibold text-white">
                  Release scan comparison
                </h3>
                <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                  Compare a follow-up scan against a baseline scan to isolate newly detected
                  issues, resolved findings, persistent defects, and load-time deltas.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="border-b border-[#1F2735] py-16 lg:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5">
                <p className="text-sm font-medium text-blue-400">Why SilentGuard</p>
                <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  Honest scope boundaries and read-only safety
                </h2>
                <p className="mt-4 text-sm sm:text-base text-slate-400 leading-relaxed">
                  Reliability tools earn developer trust by stating clearly what was inspected,
                  what could not be evaluated, and never mutating application code.
                </p>
              </div>

              <div className="lg:col-span-7 divide-y divide-[#1F2735] rounded-xl border border-[#1F2735] bg-[#11151D]">
                <div className="p-6 flex items-start gap-4">
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
                  <div>
                    <h3 className="font-display text-base font-semibold text-white">
                      Inspects, detects, and recommends — never edits your source code
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
                      SilentGuard operates strictly in read-only diagnostic mode. Engineers retain
                      full ownership of every code change and deployment.
                    </p>
                  </div>
                </div>
                <div className="p-6 flex items-start gap-4">
                  <Check className="mt-0.5 h-5 w-5 shrink-0 text-blue-400" aria-hidden="true" />
                  <div>
                    <h3 className="font-display text-base font-semibold text-white">
                      Explicit confidence levels and issue lifecycle tracking
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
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
                    <h3 className="font-display text-base font-semibold text-white">
                      Transparent public-URL inspection scope
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
                      Scans inspect externally reachable HTTP/HTTPS pages and configured DOM
                      assertions without claiming private database or source-code access.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="diagnostic-sample" className="border-b border-[#1F2735] py-16 lg:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-blue-400">Example Diagnostic Report</p>
                  <DemoDataBadge />
                </div>
                <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  Actionable technical evidence, explained clearly
                </h2>
              </div>

              <div
                role="tablist"
                aria-label="Diagnostic report examples"
                className="inline-flex rounded-lg border border-[#1F2735] bg-[#11151D] p-1 self-start sm:self-auto"
              >
                {SAMPLE_DIAGNOSTICS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    role="tab"
                    aria-selected={activeSample.id === sample.id}
                    onClick={() => setSelectedSampleId(sample.id)}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      activeSample.id === sample.id
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {sample.tabLabel}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-8 rounded-xl border border-[#1F2735] bg-[#11151D] overflow-hidden">
              <div className="p-6 border-b border-[#1F2735] flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    <span>{activeSample.appName}</span>
                    <DemoDataBadge />
                    <span aria-hidden="true">·</span>
                    <SeverityLabel severity={activeSample.severity} />
                    <span aria-hidden="true">·</span>
                    <ConfidenceLabel confidence={activeSample.confidence} />
                  </div>
                  <h3 className="font-display text-lg font-semibold text-white">
                    {activeSample.title}
                  </h3>
                  <p className="font-mono text-xs text-slate-400">
                    {activeSample.target} · {activeSample.httpSummary}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => navigate({ page: 'dashboard' })}
                  className="inline-flex items-center gap-2 rounded-md border border-[#2D3748] bg-[#161B26] px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap self-start md:self-center"
                >
                  Explore Interactive Demo
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#1F2735]">
                <div className="lg:col-span-7 p-6 space-y-5">
                  <div>
                    <h4 className="text-xs font-semibold text-slate-300 mb-2">
                      Expected vs. Observed Outcome
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-xs">
                      <div className="rounded-md bg-[#0B0D12] border border-[#1F2735] p-3">
                        <span className="block text-slate-500 mb-1">Expected</span>
                        <span className="text-emerald-400">{activeSample.expected}</span>
                      </div>
                      <div className="rounded-md bg-[#0B0D12] border border-[#1F2735] p-3">
                        <span className="block text-slate-500 mb-1">Observed</span>
                        <span className="text-red-400">{activeSample.observed}</span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold text-slate-300 mb-2">
                      Captured Technical Evidence
                    </h4>
                    <ul className="space-y-2 text-xs font-mono text-slate-300 bg-[#0B0D12] border border-[#1F2735] rounded-md p-4">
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
                    <p className="text-sm leading-relaxed text-slate-400">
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
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Ready to inspect your deployed websites?
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-400">
                Explore the interactive Demo Mode workspace or connect your SilentGuard REST API
                via <span className="font-mono text-slate-300">VITE_API_BASE_URL</span>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate({ page: 'dashboard' })}
              className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-500 transition-colors whitespace-nowrap self-start md:self-auto"
            >
              <span>Open SilentGuard Dashboard</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#1F2735] bg-[#090B10]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 text-xs text-slate-400">
          <div className="flex items-center gap-2.5">
            <BrandMark size={20} />
            <span className="font-display text-sm font-semibold text-white">SilentGuard</span>
            <span aria-hidden="true">·</span>
            <span>Read-only web reliability &amp; silent-failure diagnostics</span>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={() => navigate({ page: 'dashboard' })}
              className="hover:text-white transition-colors"
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: 'add-website' })}
              className="hover:text-white transition-colors"
            >
              Add Website
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: 'history' })}
              className="hover:text-white transition-colors"
            >
              Scan Comparison
            </button>
            <span className="text-slate-500">© {new Date().getFullYear()} SilentGuard</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
