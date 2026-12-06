import { describe, expect, it } from 'vitest';
import {
  buildIssueFingerprint,
  normalizeErrorSignature,
  normalizeUrlForFingerprint,
} from '../src/detection/fingerprint';
import {
  evaluateDetectionRules,
  type RawScanTelemetry,
} from '../src/detection/rules';

function emptyTelemetry(targetUrl = 'https://example.com'): RawScanTelemetry {
  return {
    targetUrl,
    pages: [],
    internalLinks: [],
    browserErrors: [],
    networkEvents: [],
    checkResults: [],
  };
}

const TS = '2026-12-06T08:00:00.000Z';

describe('Fingerprint stability and normalization', () => {
  it('normalizes volatile query params and transient error tokens deterministically', () => {
    const u1 = normalizeUrlForFingerprint(
      'https://EXAMPLE.com/products/42?utm_source=ads&id=7&t=12345#top',
    );
    const u2 = normalizeUrlForFingerprint(
      'https://example.com/products/42?id=7&_=99999&utm_medium=cpc',
    );
    expect(u1).toBe('https://example.com/products/42?id=7');
    expect(u1).toBe(u2);

    const s1 = normalizeErrorSignature(
      'Failed at 2026-12-06T08:00:01.123Z req 550e8400-e29b-41d4-a716-446655440000 app.js:12:34',
    );
    const s2 = normalizeErrorSignature(
      'Failed at 2026-12-06T09:15:22.456Z req 123e4567-e89b-12d3-a456-426614174000 app.js:99:1',
    );
    expect(s1).toBe(s2);

    const fp1 = buildIssueFingerprint({
      ruleId: 'SG-BROWSER-001',
      pageUrl: 'https://example.com/products/42?t=1',
      signature: s1,
    });
    const fp2 = buildIssueFingerprint({
      ruleId: 'SG-BROWSER-001',
      pageUrl: 'https://example.com/products/42?t=2',
      signature: s2,
    });
    expect(fp1).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(fp1).toBe(fp2);
  });
});

describe('Deterministic detection rules (SG-*)', () => {
  it('evaluates all 15 rules with exact categories, severities, and evidence', () => {
    // SG-AVAIL-001 (root unreachable)
    const avail1 = evaluateDetectionRules({
      ...emptyTelemetry(),
      pages: [
        {
          url: 'https://example.com',
          normalizedUrl: 'https://example.com/',
          isRoot: true,
          httpStatus: null,
          loadSuccess: false,
          loadTimeMs: null,
          errorMessage: 'net::ERR_CONNECTION_REFUSED',
          checkedAt: TS,
        },
      ],
    });
    expect(avail1.issues[0]?.ruleId).toBe('SG-AVAIL-001');
    expect(avail1.issues[0]?.severity).toBe('critical');
    expect(avail1.issues[0]?.category).toBe('availability');
    expect(avail1.unreachableUrls).toContain('https://example.com/');

    // SG-AVAIL-002 (root 5xx)
    const avail2 = evaluateDetectionRules({
      ...emptyTelemetry(),
      pages: [
        {
          url: 'https://example.com',
          normalizedUrl: 'https://example.com/',
          isRoot: true,
          httpStatus: 503,
          loadSuccess: false,
          loadTimeMs: null,
          checkedAt: TS,
        },
      ],
    });
    expect(avail2.issues[0]?.ruleId).toBe('SG-AVAIL-002');
    expect(avail2.issues[0]?.severity).toBe('high');

    // SG-AVAIL-003 (root 4xx with 401/403 access-limited guardrail)
    const avail3 = evaluateDetectionRules({
      ...emptyTelemetry(),
      pages: [
        {
          url: 'https://example.com',
          normalizedUrl: 'https://example.com/',
          isRoot: true,
          httpStatus: 403,
          loadSuccess: false,
          loadTimeMs: null,
          checkedAt: TS,
        },
      ],
    });
    expect(avail3.issues[0]?.ruleId).toBe('SG-AVAIL-003');
    expect(avail3.issues[0]?.severity).toBe('medium');
    expect(avail3.issues[0]?.title).toContain('access-limited');

    // Remaining 12 rules in one combined telemetry fixture
    const combined = evaluateDetectionRules({
      targetUrl: 'https://example.com',
      pages: [
        {
          url: 'https://example.com/',
          normalizedUrl: 'https://example.com/',
          isRoot: true,
          httpStatus: 200,
          loadSuccess: true,
          loadTimeMs: 6200, // SG-PERF-001
          checkedAt: TS,
        },
        {
          url: 'https://example.com/slow',
          normalizedUrl: 'https://example.com/slow',
          isRoot: false,
          httpStatus: 200,
          loadSuccess: true,
          loadTimeMs: 11400, // SG-PERF-002 (supersedes SG-PERF-001)
          checkedAt: TS,
        },
        {
          url: 'https://example.com/crash',
          normalizedUrl: 'https://example.com/crash',
          isRoot: false,
          sourcePageUrl: 'https://example.com/',
          httpStatus: 500, // SG-NAV-001
          loadSuccess: false,
          loadTimeMs: null,
          checkedAt: TS,
        },
      ],
      internalLinks: [
        {
          sourcePageUrl: 'https://example.com/',
          destinationUrl: 'https://example.com/gone',
          httpStatus: 404, // SG-LINK-001
          checkedAt: TS,
        },
        {
          sourcePageUrl: 'https://example.com/',
          destinationUrl: 'https://example.com/bad-link',
          httpStatus: 502, // SG-LINK-002
          checkedAt: TS,
        },
      ],
      browserErrors: [
        {
          kind: 'pageerror',
          pageUrl: 'https://example.com/',
          message: 'Uncaught ReferenceError: x is not defined',
          isFirstParty: true,
          isExtension: false,
          timestamp: TS,
        },
        {
          kind: 'console_error',
          pageUrl: 'https://example.com/',
          message: 'Failed to initialize widget',
          isFirstParty: true,
          isExtension: false,
          timestamp: TS,
        },
        // Third-party and extension errors must be ignored
        {
          kind: 'pageerror',
          pageUrl: 'https://example.com/',
          message: 'Extension error',
          isFirstParty: false,
          isExtension: true,
          timestamp: TS,
        },
      ],
      networkEvents: [
        {
          url: 'https://example.com/api/orders',
          method: 'GET',
          initiatingPageUrl: 'https://example.com/',
          isFirstParty: true,
          httpStatus: 500, // SG-API-001
          timestamp: TS,
        },
        {
          url: 'https://example.com/api/profile',
          method: 'GET',
          initiatingPageUrl: 'https://example.com/',
          isFirstParty: true,
          httpStatus: 401, // SG-API-002
          timestamp: TS,
        },
        {
          url: 'https://example.com/api/metrics',
          method: 'POST',
          initiatingPageUrl: 'https://example.com/',
          isFirstParty: true,
          httpStatus: null,
          failureText: 'net::ERR_CONNECTION_RESET', // SG-API-003
          isNavigationUnloadAbort: false,
          timestamp: TS,
        },
        // Benign unload abort & third-party failures must be ignored
        {
          url: 'https://example.com/api/ping',
          method: 'GET',
          initiatingPageUrl: 'https://example.com/',
          isFirstParty: true,
          httpStatus: null,
          failureText: 'net::ERR_ABORTED',
          isNavigationUnloadAbort: true,
          timestamp: TS,
        },
        {
          url: 'https://thirdparty.example.net/tracker',
          method: 'GET',
          initiatingPageUrl: 'https://example.com/',
          isFirstParty: false,
          httpStatus: 500,
          timestamp: TS,
        },
      ],
      checkResults: [
        {
          checkId: 'chk_1',
          checkType: 'text_present',
          checkName: 'Price visible',
          pageUrl: 'https://example.com/',
          selector: '[data-testid="price"]',
          expectedText: '₹',
          severity: 'high',
          status: 'failed', // SG-CHECK-001
          observedValue: 'N/A',
          evaluatedAt: TS,
        },
        {
          checkId: 'chk_2',
          checkType: 'element_visible',
          checkName: 'Buy button visible',
          pageUrl: 'https://example.com/',
          selector: '[data-testid="buy"]',
          severity: 'medium',
          status: 'failed', // SG-CHECK-002
          observedValue: 'not visible',
          evaluatedAt: TS,
        },
        {
          checkId: 'chk_3',
          checkType: 'text_present',
          checkName: 'Unreachable page check',
          pageUrl: 'https://example.com/crash',
          expectedText: 'OK',
          severity: 'critical',
          status: 'not_evaluated', // Must NOT create assertion_failure
          evaluatedAt: TS,
        },
      ],
    });

    const ruleIds = new Set(combined.issues.map((i) => i.ruleId));
    expect(ruleIds).toEqual(
      new Set([
        'SG-PERF-001',
        'SG-PERF-002',
        'SG-NAV-001',
        'SG-LINK-001',
        'SG-LINK-002',
        'SG-BROWSER-001',
        'SG-CONSOLE-001',
        'SG-API-001',
        'SG-API-002',
        'SG-API-003',
        'SG-CHECK-001',
        'SG-CHECK-002',
      ]),
    );

    expect(combined.notEvaluatedCheckIds).toEqual(['chk_3']);
    expect(combined.unreachableUrls).toContain('https://example.com/crash');
    expect(
      combined.issues.every(
        (i) => i.status === 'new' && i.diagnostic === null && i.evidence.length > 0,
      ),
    ).toBe(true);
  });

  it('deduplicates repeated identical symptoms on the same page', () => {
    const out = evaluateDetectionRules({
      ...emptyTelemetry(),
      browserErrors: [
        {
          kind: 'console_error',
          pageUrl: 'https://example.com/',
          message: 'Duplicate error',
          isFirstParty: true,
          isExtension: false,
          timestamp: TS,
        },
        {
          kind: 'console_error',
          pageUrl: 'https://example.com/',
          message: 'Duplicate error',
          isFirstParty: true,
          isExtension: false,
          timestamp: TS,
        },
      ],
    });

    expect(out.issues).toHaveLength(1);
    expect(out.severityCounts.medium).toBe(1);
  });
});
