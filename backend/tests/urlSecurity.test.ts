import { describe, expect, it } from 'vitest';
import { AppError } from '../src/middleware/errorHandler';
import {
  isBlockedIp,
  validatePublicUrl,
  type DnsLookupFn,
} from '../src/services/urlSecurity';

const publicDns: DnsLookupFn = async () => [
  { address: '93.184.216.34', family: 4 },
];

describe('SSRF URL and DNS validation (urlSecurity)', () => {
  it('accepts valid public HTTP and HTTPS URLs when DNS resolves to public IPs', async () => {
    const httpsRes = await validatePublicUrl('https://example.com', publicDns);
    expect(httpsRes.normalizedUrl).toBe('https://example.com');
    expect(httpsRes.origin).toBe('https://example.com');
    expect(httpsRes.resolvedAddresses).toEqual(['93.184.216.34']);

    const httpPathRes = await validatePublicUrl(
      'http://example.com/products/42?ref=1#section',
      async () => [{ address: '2606:2800:220:1:248:1893:25c8:1946', family: 6 }],
    );
    expect(httpPathRes.normalizedUrl).toBe(
      'http://example.com/products/42?ref=1',
    );
  });

  it('rejects non-HTTP schemes, malformed URLs, and embedded credentials', async () => {
    const invalidInputs = [
      'not-a-url',
      'ftp://example.com/file',
      'file:///etc/passwd',
      'javascript:alert(1)',
      'https://user:secret@example.com',
      'http://admin@example.com',
    ];

    for (const input of invalidInputs) {
      await expect(validatePublicUrl(input, publicDns)).rejects.toThrow(
        AppError,
      );
    }
  });

  it('rejects localhost and internal hostnames', async () => {
    const blockedHosts = [
      'http://localhost:3000',
      'https://sub.localhost',
      'http://localhost.localdomain',
      'http://metadata.google.internal/computeMetadata/v1/',
      'http://db.internal',
    ];

    for (const url of blockedHosts) {
      await expect(validatePublicUrl(url, publicDns)).rejects.toThrow(AppError);
    }
  });

  it('rejects loopback, private, link-local, metadata, multicast, and reserved IP literals', async () => {
    const blockedIpUrls = [
      'http://127.0.0.1:8080',
      'http://127.255.0.1',
      'http://10.0.0.1',
      'http://172.16.0.1',
      'http://172.31.255.254',
      'http://192.168.1.10',
      'http://169.254.169.254/latest/meta-data/',
      'http://0.0.0.0',
      'http://224.0.0.1',
      'http://255.255.255.255',
      'http://[::1]:4000',
      'http://[::]',
      'http://[fc00::1]',
      'http://[fd12:3456::1]',
      'http://[fe80::1]',
      'http://[ff02::1]',
      'http://[::ffff:127.0.0.1]',
      'http://[::ffff:169.254.169.254]',
    ];

    for (const url of blockedIpUrls) {
      await expect(validatePublicUrl(url, publicDns)).rejects.toThrow(AppError);
    }

    expect(isBlockedIp('93.184.216.34')).toBe(false);
    expect(isBlockedIp('172.32.0.1')).toBe(false);
    expect(isBlockedIp('2606:2800:220:1:248:1893:25c8:1946')).toBe(false);
  });

  it('rejects domains whose DNS resolves to any private or loopback IP', async () => {
    const dnsToPrivate: DnsLookupFn = async () => [
      { address: '93.184.216.34', family: 4 },
      { address: '10.0.0.5', family: 4 },
    ];

    await expect(
      validatePublicUrl('https://rebind.example.com', dnsToPrivate),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });

    const dnsToIpv6Loopback: DnsLookupFn = async () => [
      { address: '::1', family: 6 },
    ];
    await expect(
      validatePublicUrl('https://v6-loopback.example.com', dnsToIpv6Loopback),
    ).rejects.toThrow(AppError);
  });

  it('rejects when DNS resolution fails or returns no addresses', async () => {
    const failingDns: DnsLookupFn = async () => {
      throw new Error('ENOTFOUND');
    };
    const emptyDns: DnsLookupFn = async () => [];

    await expect(
      validatePublicUrl('https://missing.example.com', failingDns),
    ).rejects.toThrow(AppError);
    await expect(
      validatePublicUrl('https://empty.example.com', emptyDns),
    ).rejects.toThrow(AppError);
  });
});
