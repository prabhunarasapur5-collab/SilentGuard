import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env';

describe('Environment validation (parseEnv)', () => {
  it('applies safe defaults when optional environment variables are omitted', () => {
    const config = parseEnv({});

    expect(config.nodeEnv).toBe('development');
    expect(config.port).toBe(4000);
    expect(config.host).toBe('127.0.0.1');
    expect(config.corsOrigins).toEqual([
      'http://localhost:5173',
      'http://localhost:3000',
    ]);
    expect(config.databasePath).toBe('./data/silentguard.db');
    expect(config.jsonBodyLimit).toBe('100kb');
    expect(config.rateLimitWindowMs).toBe(60000);
    expect(config.rateLimitMaxRequests).toBe(120);
    expect(config.scanMaxPagesDefault).toBe(8);
    expect(config.scanMaxPagesLimit).toBe(20);
    expect(config.geminiApiKey).toBe('');
  });

  it('normalizes comma-separated CORS origins and parses numeric fields', () => {
    const config = parseEnv({
      NODE_ENV: 'production',
      PORT: '4100',
      HOST: '0.0.0.0',
      CORS_ORIGIN: ' https://app.example.com/ , http://localhost:5173 ',
      DATABASE_PATH: '/tmp/silentguard.db',
      JSON_BODY_LIMIT: '256kb',
      RATE_LIMIT_WINDOW_MS: '30000',
      RATE_LIMIT_MAX_REQUESTS: '60',
      SCAN_MAX_PAGES_DEFAULT: '5',
      SCAN_MAX_PAGES_LIMIT: '15',
    });

    expect(config.nodeEnv).toBe('production');
    expect(config.port).toBe(4100);
    expect(config.corsOrigins).toEqual([
      'https://app.example.com',
      'http://localhost:5173',
    ]);
    expect(config.scanMaxPagesDefault).toBe(5);
    expect(config.scanMaxPagesLimit).toBe(15);
  });

  it('rejects invalid PORT values', () => {
    expect(() => parseEnv({ PORT: 'not-a-number' })).toThrow();
    expect(() => parseEnv({ PORT: '70000' })).toThrow();
    expect(() => parseEnv({ PORT: '0' })).toThrow();
  });

  it('rejects invalid CORS_ORIGIN schemes or malformed URLs', () => {
    expect(() => parseEnv({ CORS_ORIGIN: 'ftp://example.com' })).toThrow();
    expect(() => parseEnv({ CORS_ORIGIN: 'not-a-url' })).toThrow();
    expect(() => parseEnv({ CORS_ORIGIN: '   ' })).toThrow();
  });

  it('rejects invalid JSON_BODY_LIMIT and inconsistent scan page caps', () => {
    expect(() => parseEnv({ JSON_BODY_LIMIT: '100gigabytes' })).toThrow();
    expect(() =>
      parseEnv({
        SCAN_MAX_PAGES_DEFAULT: '25',
        SCAN_MAX_PAGES_LIMIT: '20',
      }),
    ).toThrow();
  });
});
