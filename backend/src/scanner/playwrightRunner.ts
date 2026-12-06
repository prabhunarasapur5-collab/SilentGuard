import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import type {
  BrowserErrorObservation,
  CheckEvaluationObservation,
  InternalLinkObservation,
  NetworkObservation,
  PageObservation,
  RawScanTelemetry,
} from '../detection/rules';
import type { NormalizedScanOptions } from '../schemas/scan.schema';
import {
  defaultDnsLookup,
  validatePublicUrl,
  type DnsLookupFn,
} from '../services/urlSecurity';
import type { ProgressStage, ProjectCheck } from '../types/api';
import {
  isExtensionUrl,
  isLikelyDownloadUrl,
  isSameOrigin,
  normalizeCrawlUrl,
} from './urlHelpers';

export interface ScannerLimits {
  maxDepth: number;
  pageTimeoutMs: number;
  totalTimeoutMs: number;
  maxRequestsPerScan: number;
  maxLinksToCheck: number;
}

export interface ScannerSecurityConfig {
  dnsLookup: DnsLookupFn;
  allowLoopbackForTest: boolean;
}

export interface PlaywrightScanInput {
  targetUrl: string;
  options: NormalizedScanOptions;
  checks: ProjectCheck[];
  limits: ScannerLimits;
  security?: Partial<ScannerSecurityConfig>;
  onProgress?: (
    stage: ProgressStage,
    percent: number,
    message: string,
  ) => void;
}

export interface PlaywrightScanResult {
  telemetry: RawScanTelemetry;
  pagesChecked: number;
  requestsChecked: number;
  rootLoadTimeMs: number | null;
  durationMs: number;
}

export class ScannerInfrastructureError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ScannerInfrastructureError';
    this.code = code;
  }
}

interface CrawlQueueItem {
  url: string;
  normalizedUrl: string;
  depth: number;
  isRoot: boolean;
  sourcePageUrl?: string;
}

function extractFirstUrlFromStack(stack?: string): string | undefined {
  if (!stack) {
    return undefined;
  }
  const match = stack.match(/(?:https?|chrome-extension|moz-extension|safari-extension):\/\/[^\s)]+/i);
  if (!match) {
    return undefined;
  }
  // Strip trailing :line:col if attached.
  return match[0].replace(/:\d+:\d+$/, '');
}

async function evaluatePageChecks(
  page: Page,
  pageUrl: string,
  checks: ProjectCheck[],
  loadSuccess: boolean,
): Promise<CheckEvaluationObservation[]> {
  const results: CheckEvaluationObservation[] = [];
  const now = () => new Date().toISOString();

  for (const check of checks) {
    if (!loadSuccess) {
      results.push({
        checkId: check.id,
        checkType: check.type,
        checkName: check.name,
        pageUrl,
        selector: check.selector,
        expectedText: check.expectedText,
        severity: check.severity,
        status: 'not_evaluated',
        reason: 'Target page failed to load.',
        evaluatedAt: now(),
      });
      continue;
    }

    try {
      if (check.type === 'text_present') {
        const expected = check.expectedText ?? '';
        const targetLocator = check.selector
          ? page.locator(check.selector).first()
          : page.locator('body');

        const count = await targetLocator.count();
        if (count === 0) {
          results.push({
            checkId: check.id,
            checkType: check.type,
            checkName: check.name,
            pageUrl,
            selector: check.selector,
            expectedText: expected,
            severity: check.severity,
            status: 'failed',
            observedValue: '(element not found)',
            evaluatedAt: now(),
          });
          continue;
        }

        const observedText = (await targetLocator.innerText({ timeout: 2500 })) ?? '';
        const passed = observedText.includes(expected);

        results.push({
          checkId: check.id,
          checkType: check.type,
          checkName: check.name,
          pageUrl,
          selector: check.selector,
          expectedText: expected,
          severity: check.severity,
          status: passed ? 'passed' : 'failed',
          observedValue: observedText.slice(0, 300),
          evaluatedAt: now(),
        });
      } else if (check.type === 'element_visible') {
        const selector = check.selector ?? '';
        const locator = page.locator(selector).first();
        const visible = await locator.isVisible({ timeout: 2500 }).catch(() => false);

        results.push({
          checkId: check.id,
          checkType: check.type,
          checkName: check.name,
          pageUrl,
          selector,
          severity: check.severity,
          status: visible ? 'passed' : 'failed',
          observedValue: visible ? 'visible' : 'not visible',
          evaluatedAt: now(),
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Check evaluation error';
      const isSelectorError =
        msg.toLowerCase().includes('selector') ||
        msg.toLowerCase().includes('failed to parse') ||
        msg.toLowerCase().includes('is not a valid');

      results.push({
        checkId: check.id,
        checkType: check.type,
        checkName: check.name,
        pageUrl,
        selector: check.selector,
        expectedText: check.expectedText,
        severity: check.severity,
        status: isSelectorError ? 'config_error' : 'not_evaluated',
        reason: msg.slice(0, 250),
        evaluatedAt: now(),
      });
    }
  }

  return results;
}

export async function runPlaywrightScan(
  input: PlaywrightScanInput,
): Promise<PlaywrightScanResult> {
  const startedAtMs = Date.now();
  const dnsLookup = input.security?.dnsLookup ?? defaultDnsLookup;
  const allowLoopbackForTest = input.security?.allowLoopbackForTest ?? false;
  const deadlineMs = startedAtMs + input.limits.totalTimeoutMs;

  const progress = (stage: ProgressStage, percent: number, message: string) => {
    input.onProgress?.(stage, percent, message);
  };

  progress('launching_browser', 10, 'Launching isolated Chromium browser');

  let browser: Browser;
  try {
    browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    });
  } catch (err) {
    throw new ScannerInfrastructureError(
      'SCANNER_LAUNCH_FAILED',
      `Failed to launch Playwright Chromium browser: ${err instanceof Error ? err.message : 'unknown error'}`,
    );
  }

  let context: BrowserContext | null = null;

  try {
    context = await browser.newContext({
      ignoreHTTPSErrors: false,
      javaScriptEnabled: true,
    });

    const rootNormalized =
      normalizeCrawlUrl(input.targetUrl) ?? input.targetUrl;
    const targetOrigin = new URL(rootNormalized).origin;

    let requestsChecked = 0;
    const pages: PageObservation[] = [];
    const internalLinks: InternalLinkObservation[] = [];
    const browserErrors: BrowserErrorObservation[] = [];
    const networkEvents: NetworkObservation[] = [];
    const checkResults: CheckEvaluationObservation[] = [];

    const enabledChecks = input.checks.filter((c) => c.enabled);
    const checksByNormalizedUrl = new Map<string, ProjectCheck[]>();
    for (const chk of enabledChecks) {
      const norm = normalizeCrawlUrl(chk.pageUrl) ?? chk.pageUrl;
      const list = checksByNormalizedUrl.get(norm) ?? [];
      list.push(chk);
      checksByNormalizedUrl.set(norm, list);
    }
    const evaluatedCheckIds = new Set<string>();

    // Track per-request state for SSRF interception and unloading guard.
    let activePageUrl = rootNormalized;
    let isUnloadingPage = false;

    await context.route('**/*', async (route) => {
      const req = route.request();
      const reqUrl = req.url();

      if (requestsChecked >= input.limits.maxRequestsPerScan) {
        await route.abort('failed');
        return;
      }

      if (reqUrl.startsWith('data:') || reqUrl.startsWith('blob:')) {
        await route.continue();
        return;
      }

      try {
        await validatePublicUrl(reqUrl, dnsLookup, 'url', {
          allowLoopbackForTest,
        });
      } catch {
        networkEvents.push({
          url: reqUrl,
          method: req.method(),
          initiatingPageUrl: activePageUrl,
          isFirstParty: isSameOrigin(reqUrl, targetOrigin),
          httpStatus: null,
          failureText: 'Blocked by SSRF policy',
          isNavigationUnloadAbort: false,
          timestamp: new Date().toISOString(),
        });
        await route.abort('accessdenied');
        return;
      }

      await route.continue();
    });

    progress('checking_pages', 25, 'Scanning root and internal pages');

    const visitedUrls = new Set<string>();
    const queue: CrawlQueueItem[] = [
      {
        url: rootNormalized,
        normalizedUrl: rootNormalized,
        depth: 0,
        isRoot: true,
      },
    ];
    const discoveredLinks: Array<{ sourcePageUrl: string; destinationUrl: string }> = [];

    // Also schedule enabled check pages if not already queued, subject to maxPages.
    for (const [normCheckUrl] of checksByNormalizedUrl) {
      if (normCheckUrl !== rootNormalized && isSameOrigin(normCheckUrl, targetOrigin)) {
        queue.push({
          url: normCheckUrl,
          normalizedUrl: normCheckUrl,
          depth: 1,
          isRoot: false,
          sourcePageUrl: rootNormalized,
        });
      }
    }

    const page = await context.newPage();
    let rootLoadTimeMs: number | null = null;
    let rootNavigationFailed = false;

    page.on('pageerror', (err) => {
      const stackUrl = extractFirstUrlFromStack(err.stack);
      const isExt = isExtensionUrl(stackUrl);
      const isFirstParty =
        !isExt && (!stackUrl || isSameOrigin(stackUrl, targetOrigin));

      browserErrors.push({
        kind: 'pageerror',
        pageUrl: activePageUrl,
        message: err.message || String(err),
        sourceUrl: stackUrl,
        isFirstParty,
        isExtension: isExt,
        timestamp: new Date().toISOString(),
      });
    });

    page.on('console', (msg) => {
      if (msg.type() !== 'error') {
        return;
      }
      const locUrl = msg.location()?.url || undefined;
      const isExt = isExtensionUrl(locUrl);
      const isFirstParty =
        !isExt &&
        (!locUrl ||
          locUrl.startsWith('about:') ||
          isSameOrigin(locUrl, targetOrigin));

      browserErrors.push({
        kind: 'console_error',
        pageUrl: activePageUrl,
        message: msg.text(),
        sourceUrl: locUrl,
        isFirstParty,
        isExtension: isExt,
        timestamp: new Date().toISOString(),
      });
    });

    page.on('response', (res) => {
      requestsChecked += 1;
      const req = res.request();
      // Main document navigation status is evaluated directly via page.goto().
      if (req.isNavigationRequest() && req.frame() === page.mainFrame()) {
        return;
      }

      const status = res.status();
      if (status >= 400) {
        networkEvents.push({
          url: res.url(),
          method: req.method(),
          initiatingPageUrl: activePageUrl,
          isFirstParty: isSameOrigin(res.url(), targetOrigin),
          httpStatus: status,
          timestamp: new Date().toISOString(),
        });
      }
    });

    page.on('requestfailed', (req) => {
      requestsChecked += 1;
      if (req.isNavigationRequest() && req.frame() === page.mainFrame()) {
        return;
      }

      const failureText = req.failure()?.errorText ?? 'Network request failed';
      const isUnloadAbort =
        isUnloadingPage && failureText === 'net::ERR_ABORTED';

      networkEvents.push({
        url: req.url(),
        method: req.method(),
        initiatingPageUrl: activePageUrl,
        isFirstParty: isSameOrigin(req.url(), targetOrigin),
        httpStatus: null,
        failureText,
        isNavigationUnloadAbort: isUnloadAbort,
        timestamp: new Date().toISOString(),
      });
    });

    while (queue.length > 0 && pages.length < input.options.maxPages) {
      if (Date.now() > deadlineMs) {
        break;
      }

      const current = queue.shift()!;
      if (visitedUrls.has(current.normalizedUrl)) {
        continue;
      }
      visitedUrls.add(current.normalizedUrl);

      activePageUrl = current.normalizedUrl;
      isUnloadingPage = false;

      const navStartMs = Date.now();
      let httpStatus: number | null = null;
      let loadSuccess = false;
      let loadTimeMs: number | null = null;
      let errorMessage: string | undefined;

      try {
        const response = await page.goto(current.url, {
          waitUntil: 'load',
          timeout: Math.min(
            input.limits.pageTimeoutMs,
            Math.max(1000, deadlineMs - Date.now()),
          ),
        });

        // Allow short async fetch/XHR settle on page load without stalling on long-polling.
        await page
          .waitForLoadState('networkidle', { timeout: 1500 })
          .catch(() => undefined);

        httpStatus = response?.status() ?? null;
        loadSuccess = httpStatus === null || httpStatus < 400;

        const navTiming = await page
          .evaluate(() => {
            const entries = performance.getEntriesByType('navigation');
            const first = entries[0] as PerformanceNavigationTiming | undefined;
            if (!first) {
              return null;
            }
            if (first.loadEventEnd > 0 && first.loadEventEnd >= first.startTime) {
              return Math.round(first.loadEventEnd - first.startTime);
            }
            if (first.duration > 0) {
              return Math.round(first.duration);
            }
            return null;
          })
          .catch(() => null);

        loadTimeMs = navTiming ?? Math.max(0, Date.now() - navStartMs);
      } catch (err) {
        errorMessage =
          err instanceof Error ? err.message : 'Page navigation failed';
        loadSuccess = false;
        loadTimeMs = null;
      }

      if (current.isRoot) {
        rootLoadTimeMs = loadSuccess ? loadTimeMs : null;
        if (!loadSuccess && httpStatus === null) {
          rootNavigationFailed = true;
        }
      }

      pages.push({
        url: current.url,
        normalizedUrl: current.normalizedUrl,
        isRoot: current.isRoot,
        sourcePageUrl: current.sourcePageUrl,
        httpStatus,
        loadSuccess,
        loadTimeMs,
        errorMessage,
        checkedAt: new Date().toISOString(),
      });

      // Evaluate checks configured for this exact page URL.
      const pageChecks = checksByNormalizedUrl.get(current.normalizedUrl) ?? [];
      if (pageChecks.length > 0) {
        const evaluated = await evaluatePageChecks(
          page,
          current.normalizedUrl,
          pageChecks,
          loadSuccess,
        );
        for (const res of evaluated) {
          evaluatedCheckIds.add(res.checkId);
          checkResults.push(res);
        }
      }

      // Extract same-origin links if the page loaded cleanly.
      if (loadSuccess) {
        const hrefs = await page
          .$$eval('a[href]', (anchors) =>
            anchors
              .map((a) => a.getAttribute('href') ?? '')
              .filter((h) => h.trim().length > 0),
          )
          .catch(() => [] as string[]);

        for (const rawHref of hrefs) {
          const trimmed = rawHref.trim();
          if (
            trimmed.startsWith('#') ||
            trimmed.startsWith('mailto:') ||
            trimmed.startsWith('tel:') ||
            trimmed.startsWith('javascript:')
          ) {
            continue;
          }

          let resolvedHref: string;
          try {
            resolvedHref = new URL(trimmed, current.normalizedUrl).toString();
          } catch {
            continue;
          }

          const normalizedDest = normalizeCrawlUrl(resolvedHref);
          if (
            !normalizedDest ||
            !isSameOrigin(normalizedDest, targetOrigin) ||
            isLikelyDownloadUrl(normalizedDest)
          ) {
            continue;
          }

          discoveredLinks.push({
            sourcePageUrl: current.normalizedUrl,
            destinationUrl: normalizedDest,
          });

          if (
            current.depth < input.limits.maxDepth &&
            !visitedUrls.has(normalizedDest) &&
            !queue.some((q) => q.normalizedUrl === normalizedDest)
          ) {
            queue.push({
              url: normalizedDest,
              normalizedUrl: normalizedDest,
              depth: current.depth + 1,
              isRoot: false,
              sourcePageUrl: current.normalizedUrl,
            });
          }
        }
      }

      isUnloadingPage = true;
      const pct = Math.min(
        55,
        25 + Math.round((pages.length / input.options.maxPages) * 30),
      );
      progress(
        'checking_pages',
        pct,
        `Checked ${pages.length} page${pages.length === 1 ? '' : 's'}`,
      );

      if (current.isRoot && rootNavigationFailed) {
        break;
      }
    }

    // Any remaining enabled checks whose pageUrl could not be reached within scan caps are not_evaluated.
    for (const check of enabledChecks) {
      if (!evaluatedCheckIds.has(check.id)) {
        checkResults.push({
          checkId: check.id,
          checkType: check.type,
          checkName: check.name,
          pageUrl: check.pageUrl,
          selector: check.selector,
          expectedText: check.expectedText,
          severity: check.severity,
          status: 'not_evaluated',
          reason: 'Page was not reached during scan.',
          evaluatedAt: new Date().toISOString(),
        });
      }
    }

    progress('checking_requests', 65, 'Reviewing captured network requests');

    // Internal link checks for discovered links (covering 404/410/5xx without unbounded crawling).
    if (input.options.checkInternalLinks && !rootNavigationFailed) {
      progress('checking_links', 75, 'Checking discovered internal links');

      const seenLinkPairs = new Set<string>();
      const statusCache = new Map<string, { status: number | null; error?: string }>();

      for (const pageObs of pages) {
        if (pageObs.httpStatus !== null) {
          statusCache.set(pageObs.normalizedUrl, { status: pageObs.httpStatus });
        }
      }

      let linkChecksDone = 0;
      for (const link of discoveredLinks) {
        const pairKey = `${link.sourcePageUrl}|${link.destinationUrl}`;
        if (seenLinkPairs.has(pairKey)) {
          continue;
        }
        seenLinkPairs.add(pairKey);

        let cached = statusCache.get(link.destinationUrl);
        if (!cached) {
          if (
            linkChecksDone >= input.limits.maxLinksToCheck ||
            Date.now() > deadlineMs
          ) {
            continue;
          }
          linkChecksDone += 1;

          try {
            await validatePublicUrl(link.destinationUrl, dnsLookup, 'url', {
              allowLoopbackForTest,
            });
            requestsChecked += 1;
            let res = await context.request.head(link.destinationUrl, {
              timeout: Math.min(8000, input.limits.pageTimeoutMs),
              maxRedirects: 5,
            });
            if (res.status() === 405 || res.status() === 501) {
              requestsChecked += 1;
              res = await context.request.get(link.destinationUrl, {
                timeout: Math.min(8000, input.limits.pageTimeoutMs),
                maxRedirects: 5,
              });
            }
            cached = { status: res.status() };
          } catch (err) {
            cached = {
              status: null,
              error: err instanceof Error ? err.message : 'Link check failed',
            };
          }
          statusCache.set(link.destinationUrl, cached);
        }

        if (
          cached.status !== null &&
          (cached.status === 404 || cached.status === 410 || cached.status >= 500)
        ) {
          internalLinks.push({
            sourcePageUrl: link.sourcePageUrl,
            destinationUrl: link.destinationUrl,
            httpStatus: cached.status,
            errorMessage: cached.error,
            checkedAt: new Date().toISOString(),
          });
        }
      }
    }

    progress('measuring_performance', 85, 'Recording navigation timings');

    await page.close().catch(() => undefined);

    return {
      telemetry: {
        targetUrl: rootNormalized,
        pages,
        internalLinks,
        browserErrors,
        networkEvents,
        checkResults,
      },
      pagesChecked: pages.length,
      requestsChecked,
      rootLoadTimeMs,
      durationMs: Math.max(0, Date.now() - startedAtMs),
    };
  } finally {
    await context?.close().catch(() => undefined);
    await browser.close().catch(() => undefined);
  }
}
