import dns from 'node:dns';
import net from 'node:net';
import { AppError } from '../middleware/errorHandler';

export interface ResolvedAddress {
  address: string;
  family: number;
}

export type DnsLookupFn = (hostname: string) => Promise<ResolvedAddress[]>;

export interface ValidatedUrlResult {
  normalizedUrl: string;
  origin: string;
  hostname: string;
  resolvedAddresses: string[];
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata',
  'metadata.google.internal',
  'metadata.goog',
]);

const BLOCKED_HOSTNAME_SUFFIXES = [
  '.localhost',
  '.local',
  '.internal',
  '.localdomain',
];

export const defaultDnsLookup: DnsLookupFn = async (hostname: string) => {
  const results = await dns.promises.lookup(hostname, {
    all: true,
    verbatim: true,
  });
  return results.map((entry) => ({
    address: entry.address,
    family: entry.family,
  }));
};

function stripIpv6Brackets(hostname: string): string {
  if (hostname.startsWith('[') && hostname.endsWith(']')) {
    return hostname.slice(1, -1);
  }
  return hostname;
}

function ipv4ToUint32(ip: string): number | null {
  if (!net.isIPv4(ip)) {
    return null;
  }

  const parts = ip.split('.').map((part) => Number.parseInt(part, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return null;
  }

  const [a, b, c, d] = parts as [number, number, number, number];
  return (((a << 24) >>> 0) + ((b << 16) >>> 0) + ((c << 8) >>> 0) + d) >>> 0;
}

function inIpv4Cidr(ipNum: number, network: string, prefixLen: number): boolean {
  const netNum = ipv4ToUint32(network);
  if (netNum === null) {
    return false;
  }

  const mask = prefixLen === 0 ? 0 : (0xffffffff << (32 - prefixLen)) >>> 0;
  return (ipNum & mask) === (netNum & mask);
}

const BLOCKED_IPV4_CIDRS: Array<[string, number]> = [
  ['0.0.0.0', 8],       // "This" network
  ['10.0.0.0', 8],      // Private (RFC 1918)
  ['100.64.0.0', 10],   // Shared Address Space / CGNAT (RFC 6598)
  ['127.0.0.0', 8],     // Loopback
  ['169.254.0.0', 16],  // Link-local & Cloud Metadata (169.254.169.254)
  ['172.16.0.0', 12],   // Private (RFC 1918)
  ['192.0.0.0', 24],    // IETF Protocol Assignments
  ['192.0.2.0', 24],    // TEST-NET-1
  ['192.88.99.0', 24],  // 6to4 Relay Anycast (deprecated)
  ['192.168.0.0', 16],  // Private (RFC 1918)
  ['198.18.0.0', 15],   // Benchmarking
  ['198.51.100.0', 24], // TEST-NET-2
  ['203.0.113.0', 24],  // TEST-NET-3
  ['224.0.0.0', 4],     // Multicast
  ['240.0.0.0', 4],     // Reserved / Limited broadcast
];

export function isBlockedIpv4(ip: string): boolean {
  const ipNum = ipv4ToUint32(ip);
  if (ipNum === null) {
    return true;
  }

  return BLOCKED_IPV4_CIDRS.some(([network, prefix]) =>
    inIpv4Cidr(ipNum, network, prefix),
  );
}

function parseIpv6Hextets(rawIp: string): number[] | null {
  const zoneIndex = rawIp.indexOf('%');
  const ip = zoneIndex >= 0 ? rawIp.slice(0, zoneIndex) : rawIp;

  if (!net.isIPv6(ip)) {
    return null;
  }

  const doubleColonParts = ip.split('::');
  if (doubleColonParts.length > 2) {
    return null;
  }

  const parseSegment = (segment: string): number[] | null => {
    if (segment === '') {
      return [];
    }
    const tokens = segment.split(':');
    const out: number[] = [];
    for (let i = 0; i < tokens.length; i += 1) {
      const token = tokens[i]!;
      if (token.includes('.')) {
        // Embedded IPv4 address must be the final token.
        if (i !== tokens.length - 1) {
          return null;
        }
        const ipv4Num = ipv4ToUint32(token);
        if (ipv4Num === null) {
          return null;
        }
        out.push((ipv4Num >>> 16) & 0xffff, ipv4Num & 0xffff);
      } else {
        if (!/^[0-9a-fA-F]{1,4}$/.test(token)) {
          return null;
        }
        out.push(Number.parseInt(token, 16));
      }
    }
    return out;
  };

  if (doubleColonParts.length === 1) {
    const hextets = parseSegment(doubleColonParts[0]!);
    return hextets && hextets.length === 8 ? hextets : null;
  }

  const left = parseSegment(doubleColonParts[0]!);
  const right = parseSegment(doubleColonParts[1]!);
  if (!left || !right) {
    return null;
  }

  const missing = 8 - (left.length + right.length);
  if (missing < 1) {
    return null;
  }

  return [...left, ...new Array<number>(missing).fill(0), ...right];
}

function ipv4FromTwoHextets(high: number, low: number): string {
  return `${(high >>> 8) & 0xff}.${high & 0xff}.${(low >>> 8) & 0xff}.${low & 0xff}`;
}

export function isBlockedIpv6(ip: string): boolean {
  const hextets = parseIpv6Hextets(ip);
  if (!hextets) {
    return true;
  }

  const [h0, h1, h2, h3, h4, h5, h6, h7] = hextets as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];

  // ::/128 (unspecified) and ::1/128 (loopback)
  if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0 && h6 === 0 && (h7 === 0 || h7 === 1)) {
    return true;
  }

  // ::ffff:0:0/96 (IPv4-mapped) or ::/96 (deprecated IPv4-compatible)
  if (
    h0 === 0 &&
    h1 === 0 &&
    h2 === 0 &&
    h3 === 0 &&
    h4 === 0 &&
    (h5 === 0xffff || h5 === 0)
  ) {
    return isBlockedIpv4(ipv4FromTwoHextets(h6, h7));
  }

  // 64:ff9b::/96 and 64:ff9b:1::/48 (NAT64) - check embedded IPv4 in last 32 bits
  if (h0 === 0x0064 && h1 === 0xff9b && (h2 === 0 || h2 === 1)) {
    return isBlockedIpv4(ipv4FromTwoHextets(h6, h7));
  }

  // 100::/64 (Discard-only)
  if (h0 === 0x0100 && h1 === 0 && h2 === 0 && h3 === 0) {
    return true;
  }

  // 2001::/32 (Teredo), 2001:2::/48 (Benchmarking), 2001:db8::/32 (Documentation)
  if (h0 === 0x2001 && (h1 === 0x0000 || h1 === 0x0db8 || (h1 === 0x0002 && h2 === 0x0000))) {
    return true;
  }

  // 2002::/16 (6to4) - contains embedded IPv4 in h1, h2
  if (h0 === 0x2002) {
    return isBlockedIpv4(ipv4FromTwoHextets(h1, h2));
  }

  // fc00::/7 (Unique Local Addresses - private IPv6)
  if ((h0 & 0xfe00) === 0xfc00) {
    return true;
  }

  // fe80::/10 (Link-local) and fec0::/10 (Deprecated site-local)
  if ((h0 & 0xffc0) === 0xfe80 || (h0 & 0xffc0) === 0xfec0) {
    return true;
  }

  // ff00::/8 (Multicast)
  if ((h0 & 0xff00) === 0xff00) {
    return true;
  }

  return false;
}

export function isBlockedIp(ip: string): boolean {
  const cleaned = stripIpv6Brackets(ip.trim());
  const zoneIndex = cleaned.indexOf('%');
  const withoutZone = zoneIndex >= 0 ? cleaned.slice(0, zoneIndex) : cleaned;

  const ipVersion = net.isIP(withoutZone);
  if (ipVersion === 4) {
    return isBlockedIpv4(withoutZone);
  }
  if (ipVersion === 6) {
    return isBlockedIpv6(cleaned);
  }
  return true;
}

function isBlockedHostname(hostname: string): boolean {
  const lower = stripIpv6Brackets(hostname.toLowerCase());

  if (!lower) {
    return true;
  }

  if (BLOCKED_HOSTNAMES.has(lower)) {
    return true;
  }

  return BLOCKED_HOSTNAME_SUFFIXES.some((suffix) => lower.endsWith(suffix));
}

function validationError(field: string, issue: string, message?: string): AppError {
  return new AppError(400, 'VALIDATION_ERROR', message ?? issue, [
    { field, issue },
  ]);
}

export function parseAndNormalizeHttpUrl(
  rawUrl: string,
  fieldName = 'url',
): { parsed: URL; normalizedUrl: string; hostname: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed || /[\x00-\x1F\x7F]/.test(trimmed)) {
    throw validationError(fieldName, 'Invalid URL format');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw validationError(fieldName, 'Invalid URL format');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw validationError(
      fieldName,
      'Invalid URL scheme',
      'The URL must use HTTP or HTTPS.',
    );
  }

  if (parsed.username !== '' || parsed.password !== '') {
    throw validationError(
      fieldName,
      'URL credentials are not allowed',
      'URLs must not contain embedded username or password credentials.',
    );
  }

  const hostname = stripIpv6Brackets(parsed.hostname.toLowerCase());
  if (!hostname) {
    throw validationError(fieldName, 'URL hostname is missing');
  }

  // Drop fragments; keep root URL tidy when no trailing slash or search was supplied.
  const normalizedUrl =
    parsed.pathname === '/' && !parsed.search && !trimmed.endsWith('/')
      ? parsed.origin
      : `${parsed.origin}${parsed.pathname}${parsed.search}`;

  return { parsed, normalizedUrl, hostname };
}

export interface ValidatePublicUrlOptions {
  allowLoopbackForTest?: boolean;
}

function isLoopbackIp(ip: string): boolean {
  const cleaned = stripIpv6Brackets(ip.trim());
  const zoneIndex = cleaned.indexOf('%');
  const withoutZone = zoneIndex >= 0 ? cleaned.slice(0, zoneIndex) : cleaned;

  if (net.isIPv4(withoutZone)) {
    const num = ipv4ToUint32(withoutZone);
    return num !== null && inIpv4Cidr(num, '127.0.0.0', 8);
  }
  if (net.isIPv6(withoutZone)) {
    const hextets = parseIpv6Hextets(withoutZone);
    if (!hextets) return false;
    const [h0, h1, h2, h3, h4, h5, h6, h7] = hextets;
    if (
      h0 === 0 &&
      h1 === 0 &&
      h2 === 0 &&
      h3 === 0 &&
      h4 === 0 &&
      h5 === 0 &&
      h6 === 0 &&
      h7 === 1
    ) {
      return true;
    }
    if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0xffff) {
      return inIpv4Cidr(
        ipv4ToUint32(ipv4FromTwoHextets(h6!, h7!)) ?? 0,
        '127.0.0.0',
        8,
      );
    }
  }
  return false;
}

/**
 * Validates that a URL is an absolute public HTTP/HTTPS target safe against SSRF,
 * including resolving DNS and verifying every returned IPv4/IPv6 address.
 */
export async function validatePublicUrl(
  rawUrl: string,
  dnsLookup: DnsLookupFn = defaultDnsLookup,
  fieldName = 'url',
  options: ValidatePublicUrlOptions = {},
): Promise<ValidatedUrlResult> {
  const { parsed, normalizedUrl, hostname } = parseAndNormalizeHttpUrl(
    rawUrl,
    fieldName,
  );

  const allowLoopback = options.allowLoopbackForTest === true;
  const isLocalhostName = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';

  if (isBlockedHostname(hostname) && !(allowLoopback && hostname === 'localhost')) {
    throw validationError(
      fieldName,
      'Target hostname is blocked for security reasons',
      'Localhost and internal hostnames are not permitted.',
    );
  }

  const zoneIndex = hostname.indexOf('%');
  const hostWithoutZone = zoneIndex >= 0 ? hostname.slice(0, zoneIndex) : hostname;

  if (net.isIP(hostWithoutZone) !== 0) {
    const blocked = isBlockedIp(hostname) && !(allowLoopback && isLoopbackIp(hostname));
    if (blocked) {
      throw validationError(
        fieldName,
        'Target IP address is in a blocked range',
        'Loopback, private, link-local, multicast, and reserved IP addresses are not permitted.',
      );
    }

    return {
      normalizedUrl,
      origin: parsed.origin,
      hostname,
      resolvedAddresses: [hostWithoutZone],
    };
  }

  if (allowLoopback && isLocalhostName) {
    return {
      normalizedUrl,
      origin: parsed.origin,
      hostname,
      resolvedAddresses: ['127.0.0.1'],
    };
  }

  let records: ResolvedAddress[];
  try {
    records = await dnsLookup(hostname);
  } catch {
    throw validationError(
      fieldName,
      'Target hostname could not be resolved',
      'DNS resolution failed for the target URL.',
    );
  }

  if (!records || records.length === 0) {
    throw validationError(
      fieldName,
      'Target hostname resolved to no IP addresses',
      'DNS resolution returned no addresses for the target URL.',
    );
  }

  const resolvedAddresses: string[] = [];
  for (const record of records) {
    const blocked =
      isBlockedIp(record.address) &&
      !(allowLoopback && isLoopbackIp(record.address));
    if (blocked) {
      throw validationError(
        fieldName,
        'Target hostname resolved to a blocked IP address',
        'Target hostname resolved to a loopback, private, link-local, multicast, or reserved IP address.',
      );
    }
    resolvedAddresses.push(record.address);
  }

  return {
    normalizedUrl,
    origin: parsed.origin,
    hostname,
    resolvedAddresses,
  };
}
