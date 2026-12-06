import { createHash } from 'node:crypto';

const VOLATILE_QUERY_PARAMS = new Set([
  't',
  'ts',
  'timestamp',
  '_',
  'cb',
  'cachebuster',
  'cache_bust',
  'requestid',
  'request_id',
  'reqid',
  'nonce',
  'token',
  'sid',
  'session',
  'sessionid',
  'fbclid',
  'gclid',
]);

/**
 * Produces a canonical URL string suitable for deterministic fingerprinting
 * and deduplication, removing fragments and volatile tracking/cache query parameters.
 */
export function normalizeUrlForFingerprint(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    const keptParams: Array<[string, string]> = [];

    parsed.searchParams.forEach((value, key) => {
      const lowerKey = key.toLowerCase();
      if (
        VOLATILE_QUERY_PARAMS.has(lowerKey) ||
        lowerKey.startsWith('utm_')
      ) {
        return;
      }
      keptParams.push([key, value]);
    });

    keptParams.sort(([aKey, aVal], [bKey, bVal]) => {
      const keyCmp = aKey.localeCompare(bKey);
      return keyCmp !== 0 ? keyCmp : aVal.localeCompare(bVal);
    });

    const pathname =
      parsed.pathname === '' ? '/' : parsed.pathname;
    const query =
      keptParams.length > 0
        ? `?${new URLSearchParams(keptParams).toString()}`
        : '';

    return `${parsed.origin.toLowerCase()}${pathname}${query}`;
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

/**
 * Strips transient tokens (ISO timestamps, UUIDs, line/column offsets, hex IDs)
 * so recurring identical errors yield identical signatures across runs.
 */
export function normalizeErrorSignature(rawSignature: string): string {
  return rawSignature
    .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?/gi, '<ts>')
    .replace(
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
      '<uuid>',
    )
    .replace(/:\d+:\d+/g, ':<line>:<col>')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export interface FingerprintInput {
  ruleId: string;
  pageUrl: string;
  targetUrl?: string;
  selector?: string;
  signature?: string;
}

export function buildIssueFingerprint(input: FingerprintInput): string {
  const parts = [
    input.ruleId.trim().toUpperCase(),
    normalizeUrlForFingerprint(input.pageUrl),
    input.targetUrl ? normalizeUrlForFingerprint(input.targetUrl) : '',
    input.selector ? input.selector.trim() : '',
    input.signature ? normalizeErrorSignature(input.signature) : '',
  ];

  const digest = createHash('sha256')
    .update(parts.join('|'))
    .digest('hex');

  return `sha256:${digest}`;
}
