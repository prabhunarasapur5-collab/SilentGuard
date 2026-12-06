import { randomUUID } from 'node:crypto';
import type {
  Confidence,
  DetectedIssue,
  IssueCategory,
  IssueEvidence,
  Severity,
} from '../types/api';
import {
  buildIssueFingerprint,
  normalizeUrlForFingerprint,
} from './fingerprint';

export interface PageObservation {
  url: string;
  normalizedUrl: string;
  isRoot: boolean;
  sourcePageUrl?: string;
  httpStatus: number | null;
  loadSuccess: boolean;
  loadTimeMs: number | null;
  errorMessage?: string;
  checkedAt: string;
}

export interface InternalLinkObservation {
  sourcePageUrl: string;
  destinationUrl: string;
  httpStatus: number | null;
  errorMessage?: string;
  checkedAt: string;
}

export interface BrowserErrorObservation {
  kind: 'pageerror' | 'console_error';
  pageUrl: string;
  message: string;
  sourceUrl?: string;
  isFirstParty: boolean;
  isExtension: boolean;
  timestamp: string;
}

export interface NetworkObservation {
  url: string;
  method: string;
  initiatingPageUrl: string;
  isFirstParty: boolean;
  httpStatus: number | null;
  failureText?: string;
  isNavigationUnloadAbort?: boolean;
  timestamp: string;
}

export interface CheckEvaluationObservation {
  checkId: string;
  checkType: 'text_present' | 'element_visible';
  checkName: string;
  pageUrl: string;
  selector?: string;
  expectedText?: string;
  severity: Severity;
  status: 'passed' | 'failed' | 'not_evaluated' | 'config_error';
  observedValue?: string;
  reason?: string;
  evaluatedAt: string;
}

export interface RawScanTelemetry {
  targetUrl: string;
  pages: PageObservation[];
  internalLinks: InternalLinkObservation[];
  browserErrors: BrowserErrorObservation[];
  networkEvents: NetworkObservation[];
  checkResults: CheckEvaluationObservation[];
}

export interface DetectionThresholds {
  slowLoadMs: number;
  verySlowLoadMs: number;
}

export const DEFAULT_DETECTION_THRESHOLDS: DetectionThresholds = {
  slowLoadMs: 5000,
  verySlowLoadMs: 10000,
};

interface PendingIssue {
  ruleId: string;
  fingerprint: string;
  title: string;
  description: string;
  category: IssueCategory;
  severity: Severity;
  confidence: Confidence;
  pageUrl: string;
  evidence: IssueEvidence[];
  observedAt: string;
  suggestedInvestigation: string;
}

export interface EvaluatedDetectionOutput {
  issues: Array<DetectedIssue & { ruleId: string }>;
  severityCounts: Record<Severity, number>;
  unreachableUrls: string[];
  notEvaluatedCheckIds: string[];
}

function addOrMergeIssue(
  map: Map<string, PendingIssue>,
  candidate: PendingIssue,
): void {
  const existing = map.get(candidate.fingerprint);
  if (!existing) {
    map.set(candidate.fingerprint, candidate);
    return;
  }

  // Deduplicate identical symptom on the same page while retaining distinct evidence up to a safe cap.
  if (existing.evidence.length < 5) {
    const newEv = candidate.evidence[0];
    if (
      newEv &&
      !existing.evidence.some(
        (ev) =>
          ev.type === newEv.type &&
          ev.message === newEv.message &&
          ev.url === newEv.url &&
          ev.httpStatus === newEv.httpStatus,
      )
    ) {
      existing.evidence.push(newEv);
    }
  }
}

export function evaluateDetectionRules(
  telemetry: RawScanTelemetry,
  thresholds: DetectionThresholds = DEFAULT_DETECTION_THRESHOLDS,
): EvaluatedDetectionOutput {
  const issuesMap = new Map<string, PendingIssue>();
  const unreachableUrlsSet = new Set<string>();
  const notEvaluatedCheckIdsSet = new Set<string>();

  // 1. Page availability and navigation rules (SG-AVAIL-001/002/003, SG-NAV-001, SG-PERF-001/002)
  for (const page of telemetry.pages) {
    if (!page.loadSuccess && page.httpStatus === null) {
      unreachableUrlsSet.add(page.normalizedUrl);

      if (page.isRoot) {
        const errorText = page.errorMessage ?? 'Root navigation failed';
        const fingerprint = buildIssueFingerprint({
          ruleId: 'SG-AVAIL-001',
          pageUrl: page.url,
          signature: errorText,
        });
        addOrMergeIssue(issuesMap, {
          ruleId: 'SG-AVAIL-001',
          fingerprint,
          title: 'Root site is unavailable',
          description: `Navigating to the registered target URL failed (${errorText}).`,
          category: 'availability',
          severity: 'critical',
          confidence: 'high',
          pageUrl: page.url,
          observedAt: page.checkedAt,
          suggestedInvestigation:
            'Verify DNS records, TLS certificates, server availability, and firewall rules for the target URL.',
          evidence: [
            {
              type: 'navigation_error',
              timestamp: page.checkedAt,
              message: errorText,
              url: page.url,
            },
          ],
        });
      } else {
        const errorText = page.errorMessage ?? 'Navigation failed';
        const fingerprint = buildIssueFingerprint({
          ruleId: 'SG-NAV-001',
          pageUrl: page.url,
          signature: errorText,
        });
        addOrMergeIssue(issuesMap, {
          ruleId: 'SG-NAV-001',
          fingerprint,
          title: 'Internal page failed to load',
          description: `Discovered same-origin page could not be loaded${page.sourcePageUrl ? ` from ${page.sourcePageUrl}` : ''}.`,
          category: 'navigation',
          severity: 'high',
          confidence: 'high',
          pageUrl: page.url,
          observedAt: page.checkedAt,
          suggestedInvestigation:
            'Inspect routing, server logs, and availability for the failing internal page.',
          evidence: [
            {
              type: 'navigation_error',
              timestamp: page.checkedAt,
              message: errorText,
              url: page.url,
            },
          ],
        });
      }
      continue;
    }

    if (page.httpStatus !== null) {
      if (page.isRoot && page.httpStatus >= 500) {
        unreachableUrlsSet.add(page.normalizedUrl);
        const fingerprint = buildIssueFingerprint({
          ruleId: 'SG-AVAIL-002',
          pageUrl: page.url,
          signature: `http_${page.httpStatus}`,
        });
        addOrMergeIssue(issuesMap, {
          ruleId: 'SG-AVAIL-002',
          fingerprint,
          title: `Root URL returned HTTP ${page.httpStatus}`,
          description: `The registered root URL responded with server error HTTP ${page.httpStatus}.`,
          category: 'availability',
          severity: 'high',
          confidence: 'high',
          pageUrl: page.url,
          observedAt: page.checkedAt,
          suggestedInvestigation:
            'Check server logs and upstream application health for the root entry point.',
          evidence: [
            {
              type: 'http_response',
              timestamp: page.checkedAt,
              message: `Root navigation returned HTTP ${page.httpStatus}`,
              url: page.url,
              httpStatus: page.httpStatus,
            },
          ],
        });
      } else if (page.isRoot && page.httpStatus >= 400 && page.httpStatus < 500) {
        const isAccessLimited = page.httpStatus === 401 || page.httpStatus === 403;
        const fingerprint = buildIssueFingerprint({
          ruleId: 'SG-AVAIL-003',
          pageUrl: page.url,
          signature: `http_${page.httpStatus}`,
        });
        addOrMergeIssue(issuesMap, {
          ruleId: 'SG-AVAIL-003',
          fingerprint,
          title: isAccessLimited
            ? `Root URL returned HTTP ${page.httpStatus} (access-limited)`
            : `Root URL returned HTTP ${page.httpStatus}`,
          description: isAccessLimited
            ? `The root URL returned HTTP ${page.httpStatus}. This may reflect intentional authentication or bot/access controls and requires review.`
            : `The root URL responded with client error HTTP ${page.httpStatus}.`,
          category: 'availability',
          severity: 'medium',
          confidence: 'high',
          pageUrl: page.url,
          observedAt: page.checkedAt,
          suggestedInvestigation: isAccessLimited
            ? 'Verify whether authentication or WAF/access restrictions are expected on the public entry URL.'
            : 'Verify that the registered project URL points to a valid public route.',
          evidence: [
            {
              type: 'http_response',
              timestamp: page.checkedAt,
              message: `Root navigation returned HTTP ${page.httpStatus}`,
              url: page.url,
              httpStatus: page.httpStatus,
            },
          ],
        });
      } else if (!page.isRoot && page.httpStatus >= 500) {
        unreachableUrlsSet.add(page.normalizedUrl);
        const fingerprint = buildIssueFingerprint({
          ruleId: 'SG-NAV-001',
          pageUrl: page.url,
          signature: `http_${page.httpStatus}`,
        });
        addOrMergeIssue(issuesMap, {
          ruleId: 'SG-NAV-001',
          fingerprint,
          title: `Internal page returned HTTP ${page.httpStatus}`,
          description: `Discovered same-origin page returned server error HTTP ${page.httpStatus}.`,
          category: 'navigation',
          severity: 'high',
          confidence: 'high',
          pageUrl: page.url,
          observedAt: page.checkedAt,
          suggestedInvestigation:
            'Inspect server logs and route handlers for the failing internal page.',
          evidence: [
            {
              type: 'http_response',
              timestamp: page.checkedAt,
              message: `Page navigation returned HTTP ${page.httpStatus}`,
              url: page.url,
              httpStatus: page.httpStatus,
            },
          ],
        });
      }
    }

    // Performance thresholds on successfully loaded pages (SG-PERF-002 supersedes SG-PERF-001)
    if (page.loadSuccess && page.loadTimeMs !== null) {
      if (page.loadTimeMs > thresholds.verySlowLoadMs) {
        const fingerprint = buildIssueFingerprint({
          ruleId: 'SG-PERF-002',
          pageUrl: page.url,
          signature: 'load_time_gt_10000ms',
        });
        addOrMergeIssue(issuesMap, {
          ruleId: 'SG-PERF-002',
          fingerprint,
          title: `Very slow page load observed (${Math.round(page.loadTimeMs)} ms)`,
          description: `Single-run page load timing (${Math.round(page.loadTimeMs)} ms) exceeded ${thresholds.verySlowLoadMs} ms. Single-sample timing is not a full Core Web Vitals assessment.`,
          category: 'performance',
          severity: 'high',
          confidence: 'medium',
          pageUrl: page.url,
          observedAt: page.checkedAt,
          suggestedInvestigation:
            'Measure multiple samples and inspect slow network requests, render-blocking scripts, or backend latency on this route.',
          evidence: [
            {
              type: 'navigation_timing',
              timestamp: page.checkedAt,
              message: `Observed loadTimeMs = ${Math.round(page.loadTimeMs)} ms (threshold ${thresholds.verySlowLoadMs} ms)`,
              url: page.url,
              metricName: 'loadTimeMs',
              metricValue: Math.round(page.loadTimeMs),
            },
          ],
        });
      } else if (page.loadTimeMs > thresholds.slowLoadMs) {
        const fingerprint = buildIssueFingerprint({
          ruleId: 'SG-PERF-001',
          pageUrl: page.url,
          signature: 'load_time_gt_5000ms',
        });
        addOrMergeIssue(issuesMap, {
          ruleId: 'SG-PERF-001',
          fingerprint,
          title: `Slow page load observed (${Math.round(page.loadTimeMs)} ms)`,
          description: `Single-run page load timing (${Math.round(page.loadTimeMs)} ms) exceeded ${thresholds.slowLoadMs} ms. Single-sample timing is noisy and is not proof of a regression.`,
          category: 'performance',
          severity: 'medium',
          confidence: 'medium',
          pageUrl: page.url,
          observedAt: page.checkedAt,
          suggestedInvestigation:
            'Re-test over multiple runs and review large assets or slow API calls during initial load.',
          evidence: [
            {
              type: 'navigation_timing',
              timestamp: page.checkedAt,
              message: `Observed loadTimeMs = ${Math.round(page.loadTimeMs)} ms (threshold ${thresholds.slowLoadMs} ms)`,
              url: page.url,
              metricName: 'loadTimeMs',
              metricValue: Math.round(page.loadTimeMs),
            },
          ],
        });
      }
    }
  }

  // 2. Internal broken links (SG-LINK-001, SG-LINK-002)
  for (const link of telemetry.internalLinks) {
    if (link.httpStatus === 404 || link.httpStatus === 410) {
      const fingerprint = buildIssueFingerprint({
        ruleId: 'SG-LINK-001',
        pageUrl: link.sourcePageUrl,
        targetUrl: link.destinationUrl,
        signature: `http_${link.httpStatus}`,
      });
      addOrMergeIssue(issuesMap, {
        ruleId: 'SG-LINK-001',
        fingerprint,
        title: `Broken internal link returned HTTP ${link.httpStatus}`,
        description: `An internal link on ${link.sourcePageUrl} points to ${link.destinationUrl}, which returned HTTP ${link.httpStatus}.`,
        category: 'broken_link',
        severity: 'medium',
        confidence: 'high',
        pageUrl: link.sourcePageUrl,
        observedAt: link.checkedAt,
        suggestedInvestigation:
          'Update or remove the broken link target, or restore the missing route.',
        evidence: [
          {
            type: 'http_response',
            timestamp: link.checkedAt,
            message: `Link from ${link.sourcePageUrl} to ${link.destinationUrl} returned HTTP ${link.httpStatus}`,
            url: link.destinationUrl,
            httpStatus: link.httpStatus,
          },
        ],
      });
    } else if (link.httpStatus !== null && link.httpStatus >= 500) {
      const fingerprint = buildIssueFingerprint({
        ruleId: 'SG-LINK-002',
        pageUrl: link.sourcePageUrl,
        targetUrl: link.destinationUrl,
        signature: `http_${link.httpStatus}`,
      });
      addOrMergeIssue(issuesMap, {
        ruleId: 'SG-LINK-002',
        fingerprint,
        title: `Internal link target returned HTTP ${link.httpStatus}`,
        description: `An internal link on ${link.sourcePageUrl} points to ${link.destinationUrl}, which returned server error HTTP ${link.httpStatus}.`,
        category: 'broken_link',
        severity: 'high',
        confidence: 'high',
        pageUrl: link.sourcePageUrl,
        observedAt: link.checkedAt,
        suggestedInvestigation:
          'Inspect server logs for the linked route and fix the upstream 5xx error.',
        evidence: [
          {
            type: 'http_response',
            timestamp: link.checkedAt,
            message: `Link from ${link.sourcePageUrl} to ${link.destinationUrl} returned HTTP ${link.httpStatus}`,
            url: link.destinationUrl,
            httpStatus: link.httpStatus,
          },
        ],
      });
    }
  }

  // 3. Browser runtime exceptions & first-party console errors (SG-BROWSER-001, SG-CONSOLE-001)
  for (const err of telemetry.browserErrors) {
    if (err.isExtension || !err.isFirstParty) {
      continue;
    }

    if (err.kind === 'pageerror') {
      const fingerprint = buildIssueFingerprint({
        ruleId: 'SG-BROWSER-001',
        pageUrl: err.pageUrl,
        signature: err.message,
      });
      addOrMergeIssue(issuesMap, {
        ruleId: 'SG-BROWSER-001',
        fingerprint,
        title: 'Uncaught first-party browser runtime error',
        description: `An uncaught JavaScript exception occurred while loading ${err.pageUrl}: ${err.message}`,
        category: 'browser_error',
        severity: 'high',
        confidence: 'high',
        pageUrl: err.pageUrl,
        observedAt: err.timestamp,
        suggestedInvestigation:
          'Inspect browser stack traces and client-side error handling for the failing script.',
        evidence: [
          {
            type: 'page_error',
            timestamp: err.timestamp,
            message: err.message,
            url: err.pageUrl,
            source: err.sourceUrl,
          },
        ],
      });
    } else if (err.kind === 'console_error') {
      const fingerprint = buildIssueFingerprint({
        ruleId: 'SG-CONSOLE-001',
        pageUrl: err.pageUrl,
        signature: err.message,
      });
      addOrMergeIssue(issuesMap, {
        ruleId: 'SG-CONSOLE-001',
        fingerprint,
        title: 'First-party console.error observed',
        description: `A console.error message was logged on ${err.pageUrl}: ${err.message}`,
        category: 'browser_error',
        severity: 'medium',
        confidence: 'medium',
        pageUrl: err.pageUrl,
        observedAt: err.timestamp,
        suggestedInvestigation:
          'Review the browser console error and the first-party source location that emitted it.',
        evidence: [
          {
            type: 'console_error',
            timestamp: err.timestamp,
            message: err.message,
            url: err.pageUrl,
            source: err.sourceUrl,
          },
        ],
      });
    }
  }

  // 4. First-party API / network failures (SG-API-001, SG-API-002, SG-API-003)
  for (const netEvent of telemetry.networkEvents) {
    if (!netEvent.isFirstParty) {
      continue;
    }

    if (netEvent.httpStatus !== null && netEvent.httpStatus >= 500) {
      let pathSummary = netEvent.url;
      try {
        pathSummary = new URL(netEvent.url).pathname;
      } catch {
        // Keep raw URL fallback
      }

      const fingerprint = buildIssueFingerprint({
        ruleId: 'SG-API-001',
        pageUrl: netEvent.initiatingPageUrl,
        targetUrl: netEvent.url,
        signature: `${netEvent.method.toUpperCase()}_${netEvent.httpStatus}`,
      });
      addOrMergeIssue(issuesMap, {
        ruleId: 'SG-API-001',
        fingerprint,
        title: `First-party request returned HTTP ${netEvent.httpStatus}`,
        description: `A first-party ${netEvent.method.toUpperCase()} request to ${pathSummary} failed with HTTP ${netEvent.httpStatus} while loading ${netEvent.initiatingPageUrl}.`,
        category: 'api_failure',
        severity: 'high',
        confidence: 'high',
        pageUrl: netEvent.initiatingPageUrl,
        observedAt: netEvent.timestamp,
        suggestedInvestigation:
          'Inspect server logs and downstream dependency responses for the failing endpoint.',
        evidence: [
          {
            type: 'http_response',
            timestamp: netEvent.timestamp,
            message: `${netEvent.method.toUpperCase()} ${pathSummary} returned ${netEvent.httpStatus}`,
            url: netEvent.url,
            httpStatus: netEvent.httpStatus,
            method: netEvent.method.toUpperCase(),
          },
        ],
      });
    } else if (
      netEvent.httpStatus !== null &&
      netEvent.httpStatus >= 400 &&
      netEvent.httpStatus < 500
    ) {
      let pathSummary = netEvent.url;
      try {
        pathSummary = new URL(netEvent.url).pathname;
      } catch {
        // Keep raw URL fallback
      }

      const isAccessLimited =
        netEvent.httpStatus === 401 || netEvent.httpStatus === 403;
      const fingerprint = buildIssueFingerprint({
        ruleId: 'SG-API-002',
        pageUrl: netEvent.initiatingPageUrl,
        targetUrl: netEvent.url,
        signature: `${netEvent.method.toUpperCase()}_${netEvent.httpStatus}`,
      });
      addOrMergeIssue(issuesMap, {
        ruleId: 'SG-API-002',
        fingerprint,
        title: isAccessLimited
          ? `First-party request returned HTTP ${netEvent.httpStatus} (access-limited)`
          : `First-party request returned HTTP ${netEvent.httpStatus}`,
        description: isAccessLimited
          ? `A first-party ${netEvent.method.toUpperCase()} request to ${pathSummary} returned HTTP ${netEvent.httpStatus}. On an unauthenticated public scan this may reflect expected access control.`
          : `A first-party ${netEvent.method.toUpperCase()} request to ${pathSummary} failed with HTTP ${netEvent.httpStatus}.`,
        category: 'api_failure',
        severity: 'medium',
        confidence: 'medium',
        pageUrl: netEvent.initiatingPageUrl,
        observedAt: netEvent.timestamp,
        suggestedInvestigation: isAccessLimited
          ? 'Verify whether unauthenticated access to this endpoint is expected to return 401/403.'
          : 'Check request payload, endpoint route, and client parameters.',
        evidence: [
          {
            type: 'http_response',
            timestamp: netEvent.timestamp,
            message: `${netEvent.method.toUpperCase()} ${pathSummary} returned ${netEvent.httpStatus}`,
            url: netEvent.url,
            httpStatus: netEvent.httpStatus,
            method: netEvent.method.toUpperCase(),
          },
        ],
      });
    } else if (netEvent.httpStatus === null && netEvent.failureText) {
      if (netEvent.isNavigationUnloadAbort) {
        continue;
      }

      const fingerprint = buildIssueFingerprint({
        ruleId: 'SG-API-003',
        pageUrl: netEvent.initiatingPageUrl,
        targetUrl: netEvent.url,
        signature: `${netEvent.method.toUpperCase()}_${netEvent.failureText}`,
      });
      addOrMergeIssue(issuesMap, {
        ruleId: 'SG-API-003',
        fingerprint,
        title: 'First-party network request failed',
        description: `A first-party ${netEvent.method.toUpperCase()} request to ${netEvent.url} failed at the network level (${netEvent.failureText}).`,
        category: 'api_failure',
        severity: 'medium',
        confidence: 'medium',
        pageUrl: netEvent.initiatingPageUrl,
        observedAt: netEvent.timestamp,
        suggestedInvestigation:
          'Check endpoint availability, CORS headers, TLS configuration, and request timeouts.',
        evidence: [
          {
            type: 'network_failure',
            timestamp: netEvent.timestamp,
            message: `${netEvent.method.toUpperCase()} ${netEvent.url} failed: ${netEvent.failureText}`,
            url: netEvent.url,
            method: netEvent.method.toUpperCase(),
          },
        ],
      });
    }
  }

  // 5. Configured application checks (SG-CHECK-001, SG-CHECK-002)
  for (const check of telemetry.checkResults) {
    if (check.status === 'not_evaluated') {
      notEvaluatedCheckIdsSet.add(check.checkId);
      unreachableUrlsSet.add(normalizeUrlForFingerprint(check.pageUrl));
      continue;
    }

    if (check.status !== 'failed') {
      continue;
    }

    if (check.checkType === 'text_present') {
      const fingerprint = buildIssueFingerprint({
        ruleId: 'SG-CHECK-001',
        pageUrl: check.pageUrl,
        selector: check.selector ?? 'body',
        signature: `${check.checkName}|${check.expectedText ?? ''}`,
      });
      addOrMergeIssue(issuesMap, {
        ruleId: 'SG-CHECK-001',
        fingerprint,
        title: `Assertion failed: ${check.checkName}`,
        description: `Expected text "${check.expectedText ?? ''}" was not found${check.selector ? ` inside selector "${check.selector}"` : ' on page body'} at ${check.pageUrl}.`,
        category: 'assertion_failure',
        severity: check.severity,
        confidence: 'high',
        pageUrl: check.pageUrl,
        observedAt: check.evaluatedAt,
        suggestedInvestigation:
          'Inspect page rendering, API responses, and selector content on the target route.',
        evidence: [
          {
            type: 'assertion_result',
            timestamp: check.evaluatedAt,
            message: `text_present assertion "${check.checkName}" failed`,
            url: check.pageUrl,
            selector: check.selector,
            expected: check.expectedText,
            observed: check.observedValue ?? '',
          },
        ],
      });
    } else if (check.checkType === 'element_visible') {
      const fingerprint = buildIssueFingerprint({
        ruleId: 'SG-CHECK-002',
        pageUrl: check.pageUrl,
        selector: check.selector ?? '',
        signature: check.checkName,
      });
      addOrMergeIssue(issuesMap, {
        ruleId: 'SG-CHECK-002',
        fingerprint,
        title: `Assertion failed: ${check.checkName}`,
        description: `Expected element "${check.selector ?? ''}" was not visible on ${check.pageUrl}.`,
        category: 'assertion_failure',
        severity: check.severity,
        confidence: 'high',
        pageUrl: check.pageUrl,
        observedAt: check.evaluatedAt,
        suggestedInvestigation:
          'Verify whether the UI component rendered, is hidden by CSS/state, or depends on a failed API call.',
        evidence: [
          {
            type: 'assertion_result',
            timestamp: check.evaluatedAt,
            message: `element_visible assertion "${check.checkName}" failed`,
            url: check.pageUrl,
            selector: check.selector,
            expected: 'visible',
            observed: check.observedValue ?? 'not visible',
          },
        ],
      });
    }
  }

  const severityCounts: Record<Severity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
  };

  const issues: Array<DetectedIssue & { ruleId: string }> = [];
  for (const pending of issuesMap.values()) {
    severityCounts[pending.severity] += 1;
    issues.push({
      id: `iss_${randomUUID()}`,
      ruleId: pending.ruleId,
      fingerprint: pending.fingerprint,
      title: pending.title,
      description: pending.description,
      category: pending.category,
      severity: pending.severity,
      confidence: pending.confidence,
      status: 'new',
      pageUrl: pending.pageUrl,
      evidence: pending.evidence,
      observedAt: pending.observedAt,
      suggestedInvestigation: pending.suggestedInvestigation,
      diagnostic: null,
    });
  }

  return {
    issues,
    severityCounts,
    unreachableUrls: Array.from(unreachableUrlsSet),
    notEvaluatedCheckIds: Array.from(notEvaluatedCheckIdsSet),
  };
}
