import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BrandMark } from '../components/BrandMark';
import { ScanStatus } from '../types/silentguard';
import { useScrollInertia } from '../hooks/useScrollInertia';

type WalkthroughStepId = 'step-01' | 'step-02' | 'step-03';
type TimeframeKey = '1D' | '7D' | '30D' | 'ALL';

interface StepAssertionPill {
  id: string;
  label: string;
  positionClass: string;
}

interface ScenarioItem {
  id: string;
  ruleBadge: string;
  title: string;
  category: string;
  detectionMethod: string;
  caption: string;
  aiFixSummary: string;
  evidenceJson: Record<string, string | number | boolean>;
}

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const MENU_NAV_LINKS: Array<{ label: string; href: string; index: string }> = [
  { label: 'How It Works', href: '#how-it-works', index: '01' },
  { label: 'Diagnostic Sample', href: '#proof-sample', index: '02' },
  { label: 'Scenarios', href: '#scenarios', index: '03' },
  { label: 'Metrics', href: '#metrics', index: '04' },
  { label: 'FAQ', href: '#faq', index: '05' },
];

const HERO_TICKERS = ['HTTP 200', 'DOM', '5XX', 'CONSOLE'];

const WALKTHROUGH_STEPS: Array<{
  id: WalkthroughStepId;
  shortNum: string;
  pillLabel: string;
  title: string;
  description: string;
}> = [
  {
    id: 'step-01',
    shortNum: '01',
    pillLabel: 'Step 01',
    title: 'Target your app.',
    description:
      'Register any public URL and attach DOM visibility or text assertions to critical flows.',
  },
  {
    id: 'step-02',
    shortNum: '02',
    pillLabel: 'Step 02',
    title: 'Chromium inspects live.',
    description:
      'Isolated headless browsers crawl routes, capture 5xx network errors, and trap console crashes.',
  },
  {
    id: 'step-03',
    shortNum: '03',
    pillLabel: 'Step 03',
    title: 'Quantify & diff releases.',
    description:
      'Score release health and track regressions across deploys with SHA-256 issue fingerprinting.',
  },
];

const STEP_ONE_ASSERTIONS: StepAssertionPill[] = [
  {
    id: 'cart-ok',
    label: 'GET /cart · 200 OK',
    positionClass: 'sm:-top-4 sm:-left-6',
  },
  {
    id: 'pay-btn',
    label: '[data-testid="pay-btn"] · Visible',
    positionClass: 'sm:top-1/2 sm:-translate-y-1/2 sm:-right-6',
  },
  {
    id: 'order-latency',
    label: 'POST /api/order · < 400ms',
    positionClass: 'sm:-bottom-4 sm:left-8',
  },
];

const TIMEFRAME_DATA: Record<
  TimeframeKey,
  {
    reliability: string;
    curvePoints: string;
    detections: Array<{ route: string; detail: string; tone: string }>;
  }
> = {
  '1D': {
    reliability: '+98.4%',
    curvePoints: 'M 0 68 C 48 64, 92 48, 138 52 C 184 56, 212 30, 260 22 L 260 88 L 0 88 Z',
    detections: [
      { route: 'POST /api/checkout', detail: '502 Bad Gateway', tone: 'text-rose-400' },
      { route: '[data-testid="submit"]', detail: 'Missing', tone: 'text-amber-300' },
    ],
  },
  '7D': {
    reliability: '+99.1%',
    curvePoints: 'M 0 62 C 42 58, 96 42, 144 40 C 192 38, 224 24, 260 16 L 260 88 L 0 88 Z',
    detections: [
      { route: 'GET /api/shipping', detail: '503 Unavailable', tone: 'text-rose-400' },
      { route: 'app.bundle.js:142', detail: 'TypeError caught', tone: 'text-amber-300' },
    ],
  },
  '30D': {
    reliability: '+97.8%',
    curvePoints: 'M 0 70 C 52 54, 108 60, 152 38 C 196 24, 232 28, 260 20 L 260 88 L 0 88 Z',
    detections: [
      { route: 'POST /api/checkout', detail: '502 Bad Gateway', tone: 'text-rose-400' },
      { route: 'GET /docs/legacy', detail: '404 Internal link', tone: 'text-amber-300' },
    ],
  },
  ALL: {
    reliability: '+98.9%',
    curvePoints: 'M 0 66 C 48 60, 104 46, 154 34 C 204 22, 228 24, 260 14 L 260 88 L 0 88 Z',
    detections: [
      { route: 'POST /api/checkout', detail: '502 Bad Gateway', tone: 'text-rose-400' },
      { route: '[data-testid="submit"]', detail: 'Missing', tone: 'text-amber-300' },
    ],
  },
};

const SCENARIO_CARDS: ScenarioItem[] = [
  {
    id: 'dom-assertions',
    ruleBadge: 'SG-01',
    title: 'DOM Assertions',
    category: 'User-Journey Visibility',
    detectionMethod: 'Playwright selector visibility & text match after hydration',
    caption: 'Catches missing interactive controls behind HTTP 200 shells.',
    aiFixSummary:
      'Guard conditional rendering when upstream APIs fail so [data-testid="checkout-submit"] mounts cleanly or surfaces a clear retry banner instead of returning null.',
    evidenceJson: {
      ruleId: 'SG-01',
      severity: 'critical',
      route: '/cart',
      httpStatus: 200,
      selector: '[data-testid="checkout-submit"]',
      observedVisibleNodes: 0,
      fingerprint: 'sha256:8c1e74d9a2b0',
    },
  },
  {
    id: 'api-5xx',
    ruleBadge: 'SG-04',
    title: '5xx API Failures',
    category: 'First-Party XHR Reliability',
    detectionMethod: 'Passive Chromium network listener across same-origin fetch & XHR',
    caption: 'Exposes server-side gateway drops invisible to ping probes.',
    aiFixSummary:
      'Inspect POST /api/pay upstream gateway timeouts and ensure client fetch handlers surface actionable recovery UI when status >= 500 occurs.',
    evidenceJson: {
      ruleId: 'SG-04',
      severity: 'high',
      parentRoute: '/checkout',
      endpoint: 'POST /api/pay',
      status: 502,
      latencyMs: 184,
      fingerprint: 'sha256:9f4c28e170a3',
    },
  },
  {
    id: 'console-crashes',
    ruleBadge: 'SG-07',
    title: 'Console Crashes',
    category: 'Runtime Exception Capture',
    detectionMethod: 'Browser pageerror, uncaught exceptions & console.error intercept',
    caption: 'Flags unhandled TypeErrors aborting component trees.',
    aiFixSummary:
      'Add defensive null checks prior to .toFixed() in app.bundle.js:142 and wrap report containers in resilient UI error boundaries.',
    evidenceJson: {
      ruleId: 'SG-07',
      severity: 'high',
      route: '/reports',
      event: 'pageerror',
      source: 'app.bundle.js:142',
      error: "Uncaught TypeError: Cannot read 'toFixed'",
      fingerprint: 'sha256:4a92f01e6b37',
    },
  },
  {
    id: 'broken-links',
    ruleBadge: 'SG-12',
    title: 'Broken Links & Latency',
    category: 'Crawl & Load Timing',
    detectionMethod: 'Bounded SSRF-safe internal crawl & navigation timing metrics',
    caption: 'Catches dead internal paths and release latency regressions.',
    aiFixSummary:
      'Restore /docs/api-keys navigation target with a 301 redirect and defer blocking third-party scripts inflating document load above 4,800 ms.',
    evidenceJson: {
      ruleId: 'SG-12',
      severity: 'medium',
      sourcePage: '/pricing',
      brokenHref: '/docs/api-keys',
      status: 404,
      loadTimeMs: 4820,
      fingerprint: 'sha256:2d7a9031c55f',
    },
  },
];

const METRIC_CELLS = [
  {
    tag: 'SG-ENGINE · ACTIVE',
    tagColor: 'text-emerald-300',
    label: 'Deterministic detection rules',
    value: '15',
    caption: 'SG-01 to SG-15 active checks',
  },
  {
    tag: 'SANDBOX · SSRF GUARD',
    tagColor: 'text-cyan-300',
    label: 'SSRF-guarded browser isolation',
    value: '100%',
    caption: 'Read-only headless Chromium workers',
  },
  {
    tag: 'REGRESSION · DIFF ENGINE',
    tagColor: 'text-emerald-300',
    label: 'Cross-scan regression fingerprinting',
    value: 'SHA-256',
    caption: 'Baseline vs. follow-up issue diffing',
  },
];

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-1',
    question: 'How does SilentGuard differ from traditional HTTP 200 uptime monitors?',
    answer:
      'HTTP uptime checks only verify that a server responds with a 200 shell. SilentGuard launches isolated headless Chromium workers to evaluate client hydration, failing first-party XHR/5xx calls, uncaught console errors, broken internal links, and missing UI controls.',
  },
  {
    id: 'faq-2',
    question: 'Is SilentGuard strictly read-only on production applications?',
    answer:
      'Yes. Audits perform passive read-only navigation and DOM inspection against publicly reachable HTTP/HTTPS endpoints. SilentGuard never modifies source code, CI pipelines, hosting infrastructure, or private databases.',
  },
  {
    id: 'faq-3',
    question: 'How does SSRF protection secure every headless scan?',
    answer:
      'Before opening a browser context and on all redirects or subresource fetches, SilentGuard resolves DNS and blocks localhost, loopback (127.0.0.0/8, ::1), RFC1918 private ranges, link-local addresses, and cloud metadata IPs such as 169.254.169.254.',
  },
  {
    id: 'faq-4',
    question: 'How does SHA-256 cross-scan regression diffing work?',
    answer:
      'Each defect is keyed by a deterministic SHA-256 fingerprint combining its SG-* rule identifier and normalized target path. Comparing any two scans cleanly classifies new, persistent, and resolved issues while marking uninspected routes accurately.',
  },
  {
    id: 'faq-5',
    question: 'What assertions can engineering teams configure per website?',
    answer:
      'You can attach same-origin element_visible and text_present assertions tied to CSS selectors or critical page copy (for example ensuring checkout submit controls or pricing tables mount visibly after network idle).',
  },
];

function sliderPosToJourneys(pos: number): number {
  const ratio = Math.min(1, Math.max(0, pos / 1000));
  const raw = 50 * Math.pow(1000, ratio);
  if (raw < 100) return Math.round(raw / 5) * 5;
  if (raw < 1000) return Math.round(raw / 25) * 25;
  if (raw < 10000) return Math.round(raw / 250) * 250;
  return Math.min(50000, Math.round(raw / 500) * 500);
}

function journeysToSliderPos(journeys: number): number {
  const clamped = Math.min(50000, Math.max(50, journeys));
  return Math.round((Math.log(clamped / 50) / Math.log(1000)) * 1000);
}

function computePreventedFailures(journeys: number): number {
  const clamped = Math.min(50000, Math.max(50, journeys));
  const t = Math.log(clamped / 50) / Math.log(1000);
  return Math.round(18 + 1462 * Math.pow(t, 2.703));
}

function buildExponentialCurve(activeRatio: number): {
  fullLine: string;
  fullArea: string;
  activeX: number;
  activeY: number;
} {
  const width = 600;
  const height = 210;
  const padX = 12;
  const padTop = 18;
  const padBottom = 16;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const evalY = (t: number) => {
    const curve = Math.pow(t, 2.4);
    return padTop + (1 - curve) * plotH;
  };

  const steps = 40;
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    return {
      x: padX + t * plotW,
      y: evalY(t),
    };
  });

  const fullLine = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const bottomY = padTop + plotH;
  const fullArea = `${fullLine} L ${(padX + plotW).toFixed(1)} ${bottomY.toFixed(
    1
  )} L ${padX.toFixed(1)} ${bottomY.toFixed(1)} Z`;

  const clampedT = Math.min(1, Math.max(0, activeRatio));
  return {
    fullLine,
    fullArea,
    activeX: padX + clampedT * plotW,
    activeY: evalY(clampedT),
  };
}

function ScrollInertia({
  children,
  className = '',
  delayMs = 0,
  threshold = 0.12,
  initialVisible = false,
}: {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
  threshold?: number;
  initialVisible?: boolean;
}) {
  const { ref, isVisible } = useScrollInertia<HTMLDivElement>({
    threshold,
    initialVisible,
  });

  return (
    <div
      ref={ref}
      data-visible={isVisible ? 'true' : 'false'}
      className={`sg-inertia ${className}`}
      style={{
        transitionDelay: isVisible && delayMs > 0 ? `${delayMs}ms` : '0ms',
      }}
    >
      {children}
    </div>
  );
}

function AmbientLightWash({ className }: { className: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute rounded-full blur-3xl ${className}`}
      style={{
        background:
          'radial-gradient(circle, rgba(16, 185, 129, 0.14) 0%, rgba(59, 130, 246, 0.08) 42%, transparent 72%)',
      }}
    />
  );
}

export function LandingPage() {
  const { navigate, scans } = useApp();

  const [menuOpen, setMenuOpen] = useState(false);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);
  const [armedAssertions, setArmedAssertions] = useState<string[]>([
    'cart-ok',
    'pay-btn',
    'order-latency',
  ]);
  const [sliderPos, setSliderPos] = useState<number>(() => journeysToSliderPos(800));
  const [activeTimeframe, setActiveTimeframe] = useState<TimeframeKey>('1D');
  const [selectedDetectionIdx, setSelectedDetectionIdx] = useState<number>(0);
  const [activeScenarioIndex, setActiveScenarioIndex] = useState<number>(0);
  const [scenarioDirection, setScenarioDirection] = useState<'fwd' | 'bwd'>('fwd');
  const [openFaqId, setOpenFaqId] = useState<string | null>('faq-1');

  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (
        menuOpen &&
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const handleAnchorScroll = (selector: string) => {
    setMenuOpen(false);
    const el = document.querySelector(selector);
    if (el) {
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({
        behavior: prefersReduced ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  };

  const toggleAssertion = (id: string) => {
    setArmedAssertions((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectScenarioIndex = (nextIdx: number, explicitDir?: 'fwd' | 'bwd') => {
    const wrapped = (nextIdx + SCENARIO_CARDS.length) % SCENARIO_CARDS.length;
    if (wrapped === activeScenarioIndex) return;
    if (explicitDir) {
      setScenarioDirection(explicitDir);
    } else {
      setScenarioDirection(wrapped > activeScenarioIndex ? 'fwd' : 'bwd');
    }
    setActiveScenarioIndex(wrapped);
  };

  const journeysCount = sliderPosToJourneys(sliderPos);
  const preventedFailures = computePreventedFailures(journeysCount);
  const sliderRatio = sliderPos / 1000;
  const step3Curve = useMemo(() => buildExponentialCurve(sliderRatio), [sliderRatio]);
  const thumbBadgePct = Math.min(82, Math.max(18, sliderRatio * 100));

  const currentStep = WALKTHROUGH_STEPS[activeStepIndex] ?? WALKTHROUGH_STEPS[0];
  const currentTimeframeData = TIMEFRAME_DATA[activeTimeframe];
  const latestCompletedScan = scans.find((s) => s.status === ScanStatus.Completed);

  const openSampleDiagnostic = () => {
    if (latestCompletedScan) {
      navigate({ page: 'diagnostic-report', scanId: latestCompletedScan.id });
    } else {
      navigate({ page: 'dashboard' });
    }
  };

  return (
    <div className="relative min-h-screen bg-[#090A0D] text-white overflow-x-clip">
      <div
        aria-hidden="true"
        className="sg-dot-grid pointer-events-none fixed inset-0 z-0 opacity-85"
      />

      <header className="fixed top-4 inset-x-4 sm:inset-x-6 z-50 mx-auto max-w-7xl h-12 px-4 rounded-full bg-white/[0.05] backdrop-blur-xl border border-white/12 flex items-center justify-between">
        <div ref={menuContainerRef} className="relative flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            aria-label="SilentGuard home"
            className="inline-flex items-center justify-center text-white hover:opacity-90 transition-opacity duration-150"
          >
            <BrandMark size={20} />
          </button>

          <span aria-hidden="true" className="h-4 w-px bg-white/15" />

          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="landing-floating-menu"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium text-white/90 hover:text-white hover:bg-white/[0.08] transition-all duration-150 active:scale-[0.98] whitespace-nowrap"
          >
            <span aria-hidden="true" className="flex flex-col gap-[3px] w-3">
              <span
                className={`block h-[1.5px] w-full bg-current transition-transform duration-200 ${
                  menuOpen ? 'translate-y-[2.25px] rotate-45' : ''
                }`}
              />
              <span
                className={`block h-[1.5px] w-full bg-current transition-transform duration-200 ${
                  menuOpen ? '-translate-y-[2.25px] -rotate-45' : ''
                }`}
              />
            </span>
            <span>Menu</span>
          </button>

          {menuOpen && (
            <nav
              id="landing-floating-menu"
              aria-label="Landing menu"
              className="sg-panel-enter absolute left-0 top-full mt-3 w-56 rounded-2xl p-2 shadow-2xl border border-white/15 bg-[#0F1118]/95 backdrop-blur-xl text-white"
            >
              <div className="space-y-0.5">
                {MENU_NAV_LINKS.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={(e) => {
                      e.preventDefault();
                      handleAnchorScroll(item.href);
                    }}
                    className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-white hover:bg-white/10 transition-colors duration-150"
                  >
                    <span>{item.label}</span>
                    <span className="font-mono text-[10px] text-white/40 tabular-nums">
                      {item.index}
                    </span>
                  </a>
                ))}
              </div>
              <div className="my-1.5 border-t border-white/10" />
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  navigate({ page: 'dashboard' });
                }}
                className="w-full flex items-center justify-between rounded-xl bg-white/10 hover:bg-white/15 px-3 py-2 text-xs font-semibold text-white transition-colors duration-150"
              >
                <span>Dashboard</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </nav>
          )}
        </div>

        <button
          type="button"
          onClick={() => navigate({ page: 'dashboard' })}
          className="h-8 px-4 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-100 text-xs font-medium transition-all duration-150 active:scale-[0.98] whitespace-nowrap"
        >
          Launch App
        </button>
      </header>

      <main id="top" className="relative z-10">
        <section className="relative min-h-screen overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 45%, rgba(16, 185, 129, 0.22), rgba(59, 130, 246, 0.14) 40%, transparent 72%)',
            }}
          />

          <div
            aria-hidden="false"
            className="hidden xl:block pointer-events-none absolute inset-0 mx-auto max-w-[1440px] z-20"
          >
            <div
              className="sg-flank-card pointer-events-auto absolute top-[18%] left-5 2xl:left-10 w-[256px] 2xl:w-[280px] bg-[#0F1218]/80 backdrop-blur-xl border border-white/12 rounded-2xl p-4 shadow-2xl"
              style={{ '--sg-ry': '14deg', '--sg-rx': '3deg' } as React.CSSProperties}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-white/60">Release Score</span>
                <span className="rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-0.5 font-mono text-[10px] font-medium text-emerald-300 tabular-nums">
                  Health Score 98.4%
                </span>
              </div>

              <div className="my-3.5">
                <svg
                  viewBox="0 0 220 56"
                  className="w-full h-14 overflow-visible"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="sgHeroGreenArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10B981" stopOpacity="0.35" />
                      <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M 0 44 C 40 42, 72 30, 114 32 C 156 34, 184 16, 220 10 L 220 56 L 0 56 Z"
                    fill="url(#sgHeroGreenArea)"
                  />
                  <path
                    d="M 0 44 C 40 42, 72 30, 114 32 C 156 34, 184 16, 220 10"
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              <p className="font-mono text-xs text-white/85 tabular-nums">
                GET /checkout • 200 OK
              </p>
            </div>

            <div
              className="sg-flank-card pointer-events-auto absolute bottom-[16%] left-8 2xl:left-14 w-[256px] 2xl:w-[280px] bg-[#0F1218]/80 backdrop-blur-xl border border-white/12 rounded-2xl p-4 shadow-2xl"
              style={{ '--sg-ry': '14deg', '--sg-rx': '-2deg' } as React.CSSProperties}
            >
              <span className="font-mono text-[11px] text-amber-300">
                DOM Assertion • Missing
              </span>
              <p className="mt-2.5 font-mono text-xs text-white break-words">
                [data-testid=&quot;checkout-submit&quot;]
              </p>
              <p className="mt-2.5 font-mono text-[11px] text-white/55 tabular-nums">
                0 visible nodes • HTTP 200 masked
              </p>
            </div>

            <div
              className="sg-flank-card pointer-events-auto absolute top-[18%] right-5 2xl:right-10 w-[256px] 2xl:w-[280px] bg-[#0F1218]/80 backdrop-blur-xl border border-white/12 rounded-2xl p-4 shadow-2xl"
              style={{ '--sg-ry': '-14deg', '--sg-rx': '3deg' } as React.CSSProperties}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-rose-300">
                  POST /api/pay • 502 Bad Gateway
                </span>
                <span className="h-2 w-2 rounded-full bg-rose-400 shrink-0" aria-hidden="true" />
              </div>

              <div className="my-3.5">
                <svg
                  viewBox="0 0 220 56"
                  className="w-full h-14 overflow-visible"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="sgHeroRedArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#F43F5E" stopOpacity="0.32" />
                      <stop offset="100%" stopColor="#F43F5E" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M 0 14 C 46 16, 88 22, 132 38 C 168 48, 194 44, 220 50 L 220 56 L 0 56 Z"
                    fill="url(#sgHeroRedArea)"
                  />
                  <path
                    d="M 0 14 C 46 16, 88 22, 132 38 C 168 48, 194 44, 220 50"
                    fill="none"
                    stroke="#F43F5E"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              <p className="font-mono text-xs text-white/85 tabular-nums">POST /api/pay</p>
            </div>

            <div
              className="sg-flank-card pointer-events-auto absolute bottom-[16%] right-8 2xl:right-14 w-[256px] 2xl:w-[280px] bg-[#0F1218]/80 backdrop-blur-xl border border-white/12 rounded-2xl p-4 shadow-2xl"
              style={{ '--sg-ry': '-14deg', '--sg-rx': '-2deg' } as React.CSSProperties}
            >
              <span className="font-mono text-[11px] text-sky-300">
                Console Leak • Uncaught TypeError
              </span>
              <p className="mt-2.5 font-mono text-xs text-white">app.bundle.js:142</p>
              <p className="mt-2.5 font-mono text-[11px] text-white/55 tabular-nums">
                pageerror halted client render
              </p>
            </div>
          </div>

          <div className="relative z-10 max-w-2xl mx-auto text-center px-4 flex flex-col items-center justify-center min-h-screen pt-16 pb-12">
            <div className="font-mono text-[11px] tracking-[0.22em] uppercase text-white/60 mb-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
              {HERO_TICKERS.map((token, idx) => (
                <span key={token} className="inline-flex items-center gap-3">
                  {idx > 0 && <span aria-hidden="true">•</span>}
                  <span>{token}</span>
                </span>
              ))}
            </div>

            <h1 className="text-5xl sm:text-7xl lg:text-[84px] font-semibold tracking-[-0.035em] leading-[1.02] text-white">
              SilentGuard
            </h1>

            <p className="mt-5 text-base sm:text-lg leading-relaxed text-white/75 max-w-xl font-normal">
              The evidence-backed reliability platform that audits your live web application using
              isolated headless Chromium to catch the silent failures other monitors miss.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={() => navigate({ page: 'dashboard' })}
                className="h-11 px-6 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/60 shadow-[0_0_24px_rgba(16,185,129,0.28)] text-white text-sm font-medium transition-all duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] whitespace-nowrap"
              >
                Get Started
              </button>
              <button
                type="button"
                onClick={openSampleDiagnostic}
                className="h-11 px-6 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 backdrop-blur-md text-white/90 text-sm font-medium transition-all duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] whitespace-nowrap"
              >
                Inspect Live Demo
              </button>
            </div>
          </div>
        </section>

        <section
          id="how-it-works"
          className="relative border-t border-white/[0.08]"
        >
          <AmbientLightWash className="top-12 left-[-12%] h-[680px] w-[680px]" />

          <div className="relative z-10 min-h-[85vh] max-w-7xl mx-auto px-6 sm:px-12 py-16 lg:py-24 flex flex-col justify-between">
            <ScrollInertia className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center flex-1">
              <div className="lg:col-span-5 order-2 lg:order-1 flex flex-col sm:flex-row items-start gap-6 sm:gap-8">
                <div
                  role="tablist"
                  aria-label="Walkthrough phases"
                  aria-orientation="vertical"
                  className="flex sm:flex-col items-start gap-2 shrink-0"
                >
                  {WALKTHROUGH_STEPS.map((step, idx) => {
                    const isActive = activeStepIndex === idx;
                    return (
                      <button
                        key={step.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setActiveStepIndex(idx)}
                        className={
                          isActive
                            ? 'px-3 py-1 rounded-md bg-white/[0.12] border border-white/15 font-mono text-xs text-white transition-all duration-200 whitespace-nowrap'
                            : 'px-3 py-1 font-mono text-xs text-white/40 hover:text-white/80 cursor-pointer transition-colors whitespace-nowrap tabular-nums'
                        }
                      >
                        {isActive ? step.pillLabel : step.shortNum}
                      </button>
                    );
                  })}
                </div>

                <div key={currentStep.id} className="sg-step-enter min-w-0">
                  <h2 className="text-4xl sm:text-5xl font-medium tracking-[-0.03em] leading-[1.06] text-white">
                    {currentStep.title}
                  </h2>
                  <p className="text-sm text-white/60 max-w-sm mt-3 leading-relaxed">
                    {currentStep.description}
                  </p>
                </div>
              </div>

              <div className="lg:col-span-7 order-1 lg:order-2 flex items-center justify-center w-full">
                {activeStepIndex === 0 && (
                  <div
                    key="visual-step-01"
                    className="sg-step-enter relative w-full max-w-lg py-6 sm:px-8"
                  >
                    <div className="rounded-3xl bg-white/[0.05] backdrop-blur-xl border border-white/15 p-6 shadow-2xl">
                      <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                        <div className="flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
                          <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
                          <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
                        </div>
                        <span className="rounded-full bg-white/[0.06] border border-white/10 px-3 py-1 font-mono text-[11px] text-white/75 truncate">
                          https://checkout.meridian-retail.example
                        </span>
                      </div>

                      <div className="mt-5 space-y-3">
                        <div className="rounded-2xl bg-[#090A0D]/80 border border-white/[0.08] p-4 font-mono text-xs">
                          <div className="flex items-center justify-between text-white/50">
                            <span>Configured Target Policy</span>
                            <span className="text-emerald-400 tabular-nums">
                              {armedAssertions.length} / 3 active
                            </span>
                          </div>
                          <p className="mt-2 text-white">
                            Same-origin Chromium assertions attach to routes before scan execution.
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-3 font-mono text-[11px]">
                          <div className="rounded-xl bg-[#090A0D]/80 border border-white/[0.08] p-3 text-white/70">
                            element_visible
                          </div>
                          <div className="rounded-xl bg-[#090A0D]/80 border border-white/[0.08] p-3 text-white/70">
                            text_present
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 sm:mt-0 space-y-2 sm:space-y-0">
                      {STEP_ONE_ASSERTIONS.map((pill) => {
                        const armed = armedAssertions.includes(pill.id);
                        return (
                          <button
                            key={pill.id}
                            type="button"
                            onClick={() => toggleAssertion(pill.id)}
                            className={`sm:absolute ${pill.positionClass} w-full sm:w-auto rounded-full bg-[#10131C]/90 hover:bg-[#171B26] backdrop-blur-xl border px-3.5 py-2 font-mono text-[11px] flex items-center justify-between sm:justify-start gap-2.5 shadow-xl transition-all duration-200 active:scale-[0.98] ${
                              armed
                                ? 'border-emerald-400/40 text-white'
                                : 'border-white/15 text-white/50'
                            }`}
                          >
                            <span
                              className={`h-4 w-4 rounded-full inline-flex items-center justify-center border ${
                                armed
                                  ? 'bg-emerald-500 border-emerald-400 text-[#090A0D]'
                                  : 'border-white/25 text-transparent'
                              }`}
                            >
                              <Check className="h-2.5 w-2.5" aria-hidden="true" />
                            </span>
                            <span>{pill.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {activeStepIndex === 1 && (
                  <div key="visual-step-02" className="sg-step-enter w-full max-w-xl">
                    <div className="rounded-3xl bg-white/[0.05] backdrop-blur-xl border border-white/15 p-6 shadow-2xl space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                        <div className="flex items-center gap-2 font-mono text-xs text-white">
                          <Terminal className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                          <span>Live Chromium Telemetry Frame</span>
                        </div>
                        <span className="rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-0.5 font-mono text-[11px] text-emerald-300 tabular-nums">
                          12 requests · 0 console leaks · SSRF Guard active
                        </span>
                      </div>

                      <div className="rounded-2xl bg-[#090A0D]/80 border border-white/[0.08] p-4">
                        <div className="flex items-center justify-between font-mono text-[11px] text-white/50 mb-3">
                          <span>Network &amp; Exception Latency</span>
                          <span className="tabular-nums">window 0 – 600 ms</span>
                        </div>
                        <svg
                          viewBox="0 0 460 120"
                          className="w-full h-28 overflow-visible"
                          aria-hidden="true"
                        >
                          <defs>
                            <linearGradient id="sgStep2Emerald" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
                              <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
                            </linearGradient>
                          </defs>
                          <path
                            d="M 0 88 C 70 84, 130 62, 190 68 C 250 74, 320 42, 460 32 L 460 112 L 0 112 Z"
                            fill="url(#sgStep2Emerald)"
                          />
                          <path
                            d="M 0 88 C 70 84, 130 62, 190 68 C 250 74, 320 42, 460 32"
                            fill="none"
                            stroke="#10B981"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                          />
                          <path
                            d="M 0 98 C 90 96, 175 88, 240 44 C 285 18, 345 78, 460 92"
                            fill="none"
                            stroke="#F43F5E"
                            strokeWidth="1.8"
                            strokeDasharray="4 4"
                          />
                        </svg>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px]">
                        <span className="rounded-full bg-white/[0.06] border border-white/12 px-3 py-1.5 text-white tabular-nums">
                          GET /pricing · 184 ms
                        </span>
                        <span className="rounded-full bg-rose-500/15 border border-rose-400/30 px-3 py-1.5 text-rose-300 tabular-nums">
                          POST /api/pay · 502
                        </span>
                        <span className="rounded-full bg-white/[0.06] border border-white/12 px-3 py-1.5 text-white/75">
                          Read-only Chromium worker
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {activeStepIndex === 2 && (
                  <div key="visual-step-03" className="sg-step-enter w-full max-w-xl space-y-6">
                    <div>
                      <p className="font-mono text-xs uppercase tracking-[0.12em] text-white/50">
                        Silent failures prevented
                      </p>
                      <div className="mt-2 flex items-baseline gap-2.5">
                        <span className="text-5xl sm:text-6xl font-medium tracking-[-0.03em] text-white tabular-nums">
                          ~{preventedFailures.toLocaleString()}
                        </span>
                        <span className="font-mono text-sm text-white/50">/release</span>
                      </div>
                    </div>

                    <div className="relative pt-8 pb-2">
                      <svg
                        viewBox="0 0 600 210"
                        className="w-full h-44 sm:h-52 overflow-visible"
                        role="img"
                        aria-label={`Exponential curve showing ~${preventedFailures.toLocaleString()} silent failures prevented with ${journeysCount.toLocaleString()} user journeys audited`}
                      >
                        <defs>
                          <linearGradient id="sgStep3Fill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
                            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                          </linearGradient>
                          <clipPath id="sgStep3Reveal">
                            <rect x="0" y="0" width={step3Curve.activeX} height="210" />
                          </clipPath>
                        </defs>

                        <path
                          d={step3Curve.fullLine}
                          fill="none"
                          stroke="rgba(255,255,255,0.16)"
                          strokeWidth="1.5"
                        />

                        <g clipPath="url(#sgStep3Reveal)">
                          <path d={step3Curve.fullArea} fill="url(#sgStep3Fill)" />
                          <path
                            d={step3Curve.fullLine}
                            fill="none"
                            stroke="#FFFFFF"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                          />
                        </g>

                        <line
                          x1={step3Curve.activeX}
                          y1={step3Curve.activeY}
                          x2={step3Curve.activeX}
                          y2={194}
                          stroke="rgba(255,255,255,0.3)"
                          strokeWidth="1"
                          strokeDasharray="3 3"
                        />

                        <circle
                          cx={step3Curve.activeX}
                          cy={step3Curve.activeY}
                          r="7"
                          fill="rgba(255,255,255,0.22)"
                        />
                        <circle
                          cx={step3Curve.activeX}
                          cy={step3Curve.activeY}
                          r="4"
                          fill="#FFFFFF"
                        />
                      </svg>

                      <div className="relative mt-2">
                        <div
                          className="absolute -top-9 -translate-x-1/2 pointer-events-none rounded-full bg-white/[0.12] border border-white/20 backdrop-blur-md px-3 py-1 font-mono text-[11px] text-white whitespace-nowrap tabular-nums shadow-lg"
                          style={{ left: `${thumbBadgePct}%` }}
                        >
                          With {journeysCount.toLocaleString()} user journeys
                        </div>

                        <input
                          type="range"
                          aria-label="User journeys audited"
                          min={0}
                          max={1000}
                          step={5}
                          value={sliderPos}
                          onChange={(e) => setSliderPos(Number(e.target.value))}
                          className="sg-slider w-full cursor-pointer"
                          style={{
                            background: `linear-gradient(to right, #FFFFFF 0%, #FFFFFF ${
                              sliderRatio * 100
                            }%, rgba(255,255,255,0.16) ${sliderRatio * 100}%, rgba(255,255,255,0.16) 100%)`,
                          }}
                        />

                        <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-white/45 tabular-nums">
                          <span>50 user journeys</span>
                          <span>50,000 user journeys</span>
                        </div>
                      </div>
                    </div>

                    <div className="h-6 flex justify-end">
                      <p
                        className={`text-sm font-medium text-white/80 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          journeysCount > 25000
                            ? 'opacity-100 translate-y-0'
                            : 'opacity-0 translate-y-2 pointer-events-none'
                        }`}
                      >
                        This is where releases stay clean.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </ScrollInertia>

            <ScrollInertia delayMs={60} className="mt-16">
              <div className="rounded-3xl bg-white/[0.04] backdrop-blur-xl border border-white/12 px-8 py-7 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl">
                <p className="text-xl sm:text-2xl font-medium tracking-[-0.02em] text-white">
                  It&apos;s time to eliminate silent failures.
                </p>
                <button
                  type="button"
                  onClick={() => navigate({ page: 'add-website' })}
                  className="rounded-full bg-white/10 hover:bg-white/15 border border-white/15 px-5 py-2.5 text-sm font-medium text-white transition-all duration-200 active:scale-[0.98] whitespace-nowrap"
                >
                  Start a live audit
                </button>
              </div>
            </ScrollInertia>
          </div>
        </section>

        <section
          id="proof-sample"
          className="relative border-y border-white/[0.08]"
        >
          <AmbientLightWash className="-top-16 right-[6%] h-[680px] w-[680px]" />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-2">
            <div className="p-10 sm:p-16 lg:border-r border-white/[0.08] flex flex-col justify-between">
              <ScrollInertia>
                <p className="text-3xl sm:text-5xl font-medium tracking-[-0.03em] leading-[1.08] text-white/35">
                  Uptime monitors only check if your server returns 200 OK.
                </p>
                <p className="mt-12 text-3xl sm:text-5xl font-medium tracking-[-0.03em] leading-[1.08] text-white">
                  SilentGuard catches the broken flows your users actually hit.
                </p>
              </ScrollInertia>

              <p className="mt-16 text-[11px] text-white/45">
                *Evaluates 15 deterministic SG-* detection rules across DOM, network, console, and
                load-timing telemetry.
              </p>
            </div>

            <div className="p-10 sm:p-16 bg-white/[0.02] flex items-center justify-center">
              <ScrollInertia delayMs={60} className="w-full max-w-[340px]">
                <div className="rounded-[28px] bg-white/[0.05] backdrop-blur-xl border border-white/15 p-5 text-white shadow-[0_24px_70px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-white/55">Live Telemetry</span>
                    <span className="rounded-full border border-white/15 bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-white/75">
                      Demo device
                    </span>
                  </div>

                  <div className="mt-4">
                    <p className="text-3xl font-medium tracking-[-0.03em] text-white tabular-nums">
                      {currentTimeframeData.reliability}{' '}
                      <span className="text-sm font-normal text-emerald-400">Reliability</span>
                    </p>
                  </div>

                  <div className="my-4">
                    <svg
                      viewBox="0 0 260 88"
                      className="w-full h-24 overflow-visible"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id="sgDeviceEmerald" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#10B981" stopOpacity="0.34" />
                          <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
                        </linearGradient>
                      </defs>
                      <path d={currentTimeframeData.curvePoints} fill="url(#sgDeviceEmerald)" />
                      <path
                        d={currentTimeframeData.curvePoints.replace(/ L 260 88 L 0 88 Z$/, '')}
                        fill="none"
                        stroke="#10B981"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>

                  <div className="flex items-center gap-1.5 rounded-full bg-[#090A0D]/70 border border-white/10 p-1">
                    {(['1D', '7D', '30D', 'ALL'] as TimeframeKey[]).map((tf) => {
                      const active = activeTimeframe === tf;
                      return (
                        <button
                          key={tf}
                          type="button"
                          onClick={() => setActiveTimeframe(tf)}
                          className={`flex-1 rounded-full py-1 font-mono text-[11px] transition-colors duration-150 ${
                            active
                              ? 'bg-white text-[#0A0B0E] font-semibold'
                              : 'text-white/55 hover:text-white'
                          }`}
                        >
                          {tf}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-5 pt-4 border-t border-white/10">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-white/45 mb-2.5">
                      Recent Detections
                    </p>
                    <div className="space-y-2">
                      {currentTimeframeData.detections.map((item, idx) => {
                        const isSelected = selectedDetectionIdx === idx;
                        return (
                          <button
                            key={item.route}
                            type="button"
                            onClick={() => setSelectedDetectionIdx(idx)}
                            className={`w-full text-left rounded-xl border px-3 py-2.5 font-mono text-[11px] transition-colors duration-150 ${
                              isSelected
                                ? 'bg-white/[0.1] border-white/25'
                                : 'bg-[#090A0D]/60 border-white/10 hover:bg-white/[0.06]'
                            }`}
                          >
                            <div className="text-white truncate">{item.route}</div>
                            <div className={`mt-0.5 ${item.tone}`}>{item.detail}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </ScrollInertia>
            </div>
          </div>
        </section>

        <section
          id="scenarios"
          className="relative py-24 px-6 sm:px-12"
        >
          <AmbientLightWash className="top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[760px] w-[760px]" />

          <div className="relative z-10 max-w-7xl mx-auto">
            <ScrollInertia className="flex flex-col items-center">
              <span className="px-3.5 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 font-mono text-xs font-medium text-emerald-300">
                Diagnostic Scenarios
              </span>
              <h2 className="mt-4 text-4xl sm:text-6xl font-medium tracking-[-0.03em] text-white text-center">
                Built for real production failures.
              </h2>
            </ScrollInertia>

            <ScrollInertia delayMs={60} className="mt-14">
              <div className="flex flex-col lg:flex-row gap-4 items-stretch">
                {SCENARIO_CARDS.map((card, idx) => {
                  const isExpanded = activeScenarioIndex === idx;
                  const animClass =
                    scenarioDirection === 'fwd'
                      ? 'sg-scenario-content-fwd'
                      : 'sg-scenario-content-bwd';

                  return (
                    <article
                      key={card.id}
                      className={`sg-scenario-card min-w-0 rounded-3xl backdrop-blur-xl overflow-hidden ${
                        isExpanded
                          ? 'lg:flex-[2.4] bg-white/[0.05] border border-white/15 shadow-2xl'
                          : 'lg:flex-[0.85] bg-white/[0.03] hover:bg-white/[0.08] border border-white/12 hover:border-white/25 hover:-translate-y-0.5'
                      }`}
                    >
                      {isExpanded ? (
                        <div
                          key={card.id}
                          className={`${animClass} h-full grid grid-cols-1 md:grid-cols-2`}
                        >
                          <div className="bg-[#090A0D]/75 border-b md:border-b-0 md:border-r border-white/10 p-6 sm:p-8 flex flex-col justify-between gap-6">
                            <div className="flex items-center justify-between gap-3">
                              <span className="rounded-full bg-white/10 border border-white/15 px-3 py-1 font-mono text-xs text-emerald-300 tabular-nums">
                                {card.ruleBadge}
                              </span>
                              <span className="font-mono text-[11px] text-white/50">
                                evidence.json
                              </span>
                            </div>

                            <pre className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 font-mono text-[11px] leading-relaxed text-emerald-200 overflow-x-auto tabular-nums">
                              {JSON.stringify(card.evidenceJson, null, 2)}
                            </pre>

                            <p className="text-xs text-white/60 leading-relaxed">{card.caption}</p>
                          </div>

                          <div className="p-6 sm:p-8 flex flex-col justify-between gap-6">
                            <div className="space-y-4">
                              <div>
                                <p className="font-mono text-[11px] uppercase tracking-wider text-white/50">
                                  {card.category}
                                </p>
                                <h3 className="mt-1 text-2xl font-medium tracking-[-0.025em] text-white">
                                  {card.title}
                                </h3>
                              </div>

                              <div className="border-t border-white/10 pt-4">
                                <p className="font-mono text-[11px] text-white/50">
                                  Detection Method
                                </p>
                                <p className="mt-1 text-sm text-white/80 leading-relaxed">
                                  {card.detectionMethod}
                                </p>
                              </div>

                              <div className="border-t border-white/10 pt-4">
                                <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-emerald-300">
                                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>AI Root-Cause Fix Summary</span>
                                </div>
                                <p className="mt-1.5 text-sm text-white/65 leading-relaxed">
                                  {card.aiFixSummary}
                                </p>
                              </div>
                            </div>

                            <div className="pt-2">
                              <button
                                type="button"
                                onClick={openSampleDiagnostic}
                                className="inline-flex items-center gap-2 rounded-full bg-white hover:bg-neutral-100 px-5 py-2.5 text-xs font-semibold text-[#0A0B0E] transition-all duration-200 active:scale-[0.98] whitespace-nowrap"
                              >
                                <span>Inspect Live Sample</span>
                                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => selectScenarioIndex(idx)}
                          className="w-full h-full min-h-[112px] lg:min-h-[410px] p-6 flex lg:flex-col items-center lg:items-start justify-between gap-4 text-left cursor-pointer"
                        >
                          <div className="flex lg:flex-col items-center lg:items-start gap-3 min-w-0">
                            <span className="rounded-full bg-white/10 border border-white/15 px-2.5 py-0.5 font-mono text-[11px] text-emerald-300 tabular-nums shrink-0">
                              {card.ruleBadge}
                            </span>
                            <span className="text-lg font-medium tracking-[-0.02em] text-white">
                              {card.title}
                            </span>
                            <span className="hidden lg:block text-xs leading-relaxed text-white/50">
                              {card.caption}
                            </span>
                          </div>
                          <span className="w-8 h-8 rounded-full bg-white/10 border border-white/15 inline-flex items-center justify-center shrink-0">
                            <Plus className="h-4 w-4 text-white" aria-hidden="true" />
                          </span>
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>

              <div className="mt-8 flex justify-center">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.06] backdrop-blur-xl border border-white/15 text-white">
                  <button
                    type="button"
                    aria-label="Previous diagnostic scenario"
                    onClick={() => selectScenarioIndex(activeScenarioIndex - 1, 'bwd')}
                    className="p-1 text-white/70 hover:text-white transition-colors"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>

                  <div className="flex items-center gap-1.5 px-1">
                    {SCENARIO_CARDS.map((card, idx) => (
                      <button
                        key={card.id}
                        type="button"
                        aria-label={`Select ${card.title}`}
                        onClick={() => selectScenarioIndex(idx)}
                        className={`h-2 rounded-full transition-all duration-200 ${
                          activeScenarioIndex === idx
                            ? 'w-6 bg-white'
                            : 'w-2 bg-white/30 hover:bg-white/55'
                        }`}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    aria-label="Next diagnostic scenario"
                    onClick={() => selectScenarioIndex(activeScenarioIndex + 1, 'fwd')}
                    className="p-1 text-white/70 hover:text-white transition-colors"
                  >
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </ScrollInertia>
          </div>
        </section>

        <section
          id="metrics"
          className="relative border-y border-white/[0.08]"
        >
          <AmbientLightWash className="-top-24 left-[8%] h-[620px] w-[620px]" />

          <div className="relative z-10 grid grid-cols-1 md:grid-cols-3">
            {METRIC_CELLS.map((cell, idx) => (
              <div
                key={cell.label}
                className={`bg-white/[0.03] hover:bg-white/[0.06] backdrop-blur-xl transition-colors duration-200 p-10 sm:p-14 flex flex-col justify-between min-h-[300px] ${
                  idx < 2 ? 'md:border-r border-b md:border-b-0 border-white/[0.08]' : ''
                }`}
              >
                <ScrollInertia
                  delayMs={idx * 60}
                  className="flex-1 flex flex-col justify-between gap-10"
                >
                  <div className="space-y-2">
                    <p
                      className={`font-mono text-[11px] uppercase tracking-wider ${cell.tagColor}`}
                    >
                      {cell.tag}
                    </p>
                    <p className="text-sm font-medium text-white/70">{cell.label}</p>
                  </div>

                  <div>
                    <p className="text-6xl sm:text-7xl font-medium tracking-[-0.04em] text-white tabular-nums">
                      {cell.value}
                    </p>
                    <p className="mt-2 font-mono text-xs text-white/50 tabular-nums">
                      {cell.caption}
                    </p>
                  </div>
                </ScrollInertia>
              </div>
            ))}
          </div>
        </section>

        <section id="faq" className="relative border-b border-white/[0.08]">
          <AmbientLightWash className="bottom-0 right-[-8%] h-[680px] w-[680px]" />

          <div className="relative z-10 max-w-7xl mx-auto px-6 sm:px-12 py-24 grid grid-cols-1 lg:grid-cols-12 gap-12">
            <ScrollInertia className="lg:col-span-4">
              <h2 className="text-5xl sm:text-6xl font-medium tracking-[-0.03em] text-white">
                FAQ
              </h2>
              <p className="mt-4 text-sm text-white/55 max-w-xs leading-relaxed">
                Deterministic inspection scope, SSRF enforcement, and fingerprint diff guarantees.
              </p>
            </ScrollInertia>

            <ScrollInertia delayMs={60} className="lg:col-span-8">
              <div className="pb-6 flex flex-wrap items-center justify-between gap-4">
                <span className="font-mono text-xs text-white/50">
                  5 core architecture questions
                </span>
                <button
                  type="button"
                  onClick={() => navigate({ page: 'dashboard' })}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/15 backdrop-blur-md border border-white/15 px-4 py-1.5 text-xs font-semibold text-white transition-colors duration-150 whitespace-nowrap"
                >
                  <span>Open Dashboard</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="border-b border-white/10">
                {FAQ_ITEMS.map((item) => {
                  const isOpen = openFaqId === item.id;
                  return (
                    <div key={item.id} className="border-t border-white/10 py-6">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqId((prev) => (prev === item.id ? null : item.id))}
                        className="w-full flex items-center justify-between gap-4 text-left"
                      >
                        <span className="text-base sm:text-lg font-medium tracking-[-0.02em] text-white">
                          {item.question}
                        </span>
                        <span
                          className={`w-8 h-8 rounded-full bg-white/10 border border-white/15 inline-flex items-center justify-center shrink-0 text-white transition-transform duration-200 motion-reduce:transition-none ${
                            isOpen ? 'rotate-45' : ''
                          }`}
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                        </span>
                      </button>

                      <div className="sg-drawer" data-open={isOpen ? 'true' : 'false'}>
                        <div>
                          <p className="pt-4 pr-10 text-sm sm:text-base leading-relaxed text-white/65">
                            {item.answer}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </ScrollInertia>
          </div>
        </section>

        <section className="relative min-h-[75vh] px-6 sm:px-12 py-24 flex items-center">
          <AmbientLightWash className="top-1/2 left-[22%] -translate-y-1/2 h-[720px] w-[720px]" />

          <div className="relative z-10 max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <ScrollInertia className="lg:col-span-6 space-y-8">
              <h2 className="text-4xl sm:text-6xl font-medium tracking-[-0.03em] leading-[1.06] text-white max-w-xl">
                Audit your web app in seconds.
              </h2>
              <button
                type="button"
                onClick={() => navigate({ page: 'dashboard' })}
                className="inline-flex items-center gap-2 rounded-full bg-white hover:bg-neutral-100 px-6 py-3.5 text-sm font-semibold text-[#0A0B0E] transition-all duration-200 active:scale-[0.98] whitespace-nowrap"
              >
                <span>Launch SilentGuard</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </ScrollInertia>

            <ScrollInertia delayMs={60} className="lg:col-span-6 flex lg:justify-end">
              <div className="w-full max-w-[360px] rounded-[28px] bg-white/[0.05] backdrop-blur-xl border border-white/15 p-6 text-white shadow-[0_24px_70px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)]">
                <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-white/50">
                  <span>Live Diagnostic Card</span>
                  <span className="text-emerald-400">SG-CHECK-002</span>
                </div>
                <p className="mt-4 text-lg font-medium tracking-[-0.02em] text-white tabular-nums">
                  Meridian Storefront · 78% Health Score
                </p>
                <p className="mt-2 font-mono text-xs text-rose-300">
                  1 Critical · Checkout CTA missing on HTTP 200
                </p>
                <div className="mt-5 pt-4 border-t border-white/10 flex items-center justify-between">
                  <span className="font-mono text-[11px] text-white/50 tabular-nums">
                    sha256:8c1e...e11
                  </span>
                  <button
                    type="button"
                    onClick={openSampleDiagnostic}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-white hover:text-emerald-300 transition-colors"
                  >
                    <span>Open Preview</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </ScrollInertia>
          </div>
        </section>

        <footer className="relative z-10 border-t border-white/10 bg-[#07080A]/80 backdrop-blur-md px-6 sm:px-12 py-16 text-white">
          <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-2 space-y-3 text-xs">
              <p className="font-mono uppercase tracking-wider text-white/40">Platform</p>
              <ul className="space-y-2 text-white/75">
                <li>
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'dashboard' })}
                    className="hover:text-white transition-colors"
                  >
                    Dashboard
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'add-website' })}
                    className="hover:text-white transition-colors"
                  >
                    Add Website
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'history' })}
                    className="hover:text-white transition-colors"
                  >
                    Scan Comparison
                  </button>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2 space-y-3 text-xs">
              <p className="font-mono uppercase tracking-wider text-white/40">Architecture</p>
              <ul className="space-y-2 text-white/75">
                <li>
                  <a
                    href="#how-it-works"
                    onClick={(e) => {
                      e.preventDefault();
                      handleAnchorScroll('#how-it-works');
                    }}
                    className="hover:text-white transition-colors"
                  >
                    3-Step Inspection
                  </a>
                </li>
                <li>
                  <a
                    href="#scenarios"
                    onClick={(e) => {
                      e.preventDefault();
                      handleAnchorScroll('#scenarios');
                    }}
                    className="hover:text-white transition-colors"
                  >
                    Diagnostic Scenarios
                  </a>
                </li>
                <li>
                  <a
                    href="#metrics"
                    onClick={(e) => {
                      e.preventDefault();
                      handleAnchorScroll('#metrics');
                    }}
                    className="hover:text-white transition-colors"
                  >
                    SG-* Rules &amp; Metrics
                  </a>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2 space-y-3 text-xs">
              <p className="font-mono uppercase tracking-wider text-white/40">Project</p>
              <ul className="space-y-2 text-white/75">
                <li>
                  <a
                    href="#proof-sample"
                    onClick={(e) => {
                      e.preventDefault();
                      handleAnchorScroll('#proof-sample');
                    }}
                    className="hover:text-white transition-colors"
                  >
                    Diagnostic Sample
                  </a>
                </li>
                <li>
                  <a
                    href="#faq"
                    onClick={(e) => {
                      e.preventDefault();
                      handleAnchorScroll('#faq');
                    }}
                    className="hover:text-white transition-colors"
                  >
                    Security FAQ
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={openSampleDiagnostic}
                    className="hover:text-white transition-colors"
                  >
                    Report View
                  </button>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-6 flex flex-col justify-between gap-6">
              <p className="text-xs leading-relaxed text-white/45 max-w-lg lg:ml-auto lg:text-right">
                Read-only headless Chromium diagnostics operating on publicly reachable HTTP and
                HTTPS pages with SSRF DNS filtering and configured same-origin DOM assertions.
                Demo fixtures display isolated sample metrics unless Live REST API mode is enabled.
              </p>

              <div className="flex items-center justify-between lg:justify-end gap-4 text-xs text-white/60">
                <span className="tabular-nums">© {new Date().getFullYear()} SilentGuard</span>
                <div className="inline-flex items-center gap-2 text-white">
                  <BrandMark size={20} />
                  <span className="font-semibold tracking-[-0.02em]">SilentGuard</span>
                </div>
              </div>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}
