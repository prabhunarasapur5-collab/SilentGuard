import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { parseEnv } from '../src/config/env';
import { openDatabase, type SqliteDatabase } from '../src/db/connection';
import { runMigrations } from '../src/db/migrations';

const openDbs: SqliteDatabase[] = [];

function createTestApp(overrides: Record<string, string | undefined> = {}) {
  const env = parseEnv({
    NODE_ENV: 'test',
    DATABASE_PATH: ':memory:',
    CORS_ORIGIN: 'http://localhost:5173,http://localhost:3000',
    ...overrides,
  });
  const db = openDatabase(env.databasePath);
  openDbs.push(db);
  runMigrations(db);
  return createApp({ env, db });
}

afterEach(() => {
  while (openDbs.length > 0) {
    openDbs.pop()?.close();
  }
});

describe('GET /health and error middleware', () => {
  it('returns HTTP 200 with exact health payload and X-Request-Id header', async () => {
    const app = createTestApp();
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toMatch(/^req_/);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('silentguard-api');
    expect(typeof res.body.timestamp).toBe('string');
    expect(Number.isNaN(Date.parse(res.body.timestamp))).toBe(false);
    expect(res.body.timestamp).toMatch(/Z$/);
  });

  it('returns standard 404 error envelope for unknown routes', async () => {
    const app = createTestApp();
    const res = await request(app).get('/api/v1/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Route GET /api/v1/does-not-exist was not found.',
        details: [],
        requestId: expect.stringMatching(/^req_/),
      },
    });
  });

  it('allows configured CORS origins and blocks disallowed origins with standard error envelope', async () => {
    const app = createTestApp();

    const allowedRes = await request(app)
      .get('/health')
      .set('Origin', 'http://localhost:5173');
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );

    const blockedRes = await request(app)
      .get('/health')
      .set('Origin', 'https://evil.example.com');
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body).toEqual({
      error: {
        code: 'CORS_ORIGIN_DENIED',
        message: 'Origin is not allowed by CORS policy.',
        details: [],
        requestId: expect.stringMatching(/^req_/),
      },
    });
  });

  it('returns 400 INVALID_JSON on malformed JSON payloads', async () => {
    const app = createTestApp();
    const res = await request(app)
      .post('/api/v1/projects')
      .set('Content-Type', 'application/json')
      .send('{bad json');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        code: 'INVALID_JSON',
        message: 'Request body contains malformed JSON.',
        details: [],
        requestId: expect.stringMatching(/^req_/),
      },
    });
  });

  it('returns 413 PAYLOAD_TOO_LARGE when JSON body exceeds configured limit', async () => {
    const app = createTestApp({ JSON_BODY_LIMIT: '50b' });
    const res = await request(app)
      .post('/api/v1/projects')
      .send({ name: 'A'.repeat(200), url: 'https://example.com' });

    expect(res.status).toBe(413);
    expect(res.body).toEqual({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request body exceeds the maximum allowed size.',
        details: [],
        requestId: expect.stringMatching(/^req_/),
      },
    });
  });

  it('returns 429 RATE_LIMIT_EXCEEDED when rate limit is exceeded', async () => {
    const app = createTestApp({ RATE_LIMIT_MAX_REQUESTS: '2' });

    await request(app).get('/api/v1/unknown');
    await request(app).get('/api/v1/unknown');
    const limited = await request(app).get('/api/v1/unknown');

    expect(limited.status).toBe(429);
    expect(limited.body).toEqual({
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests. Please try again later.',
        details: [],
        requestId: expect.stringMatching(/^req_/),
      },
    });
  });

  it('skips rate limiting for GET /health and read-only scan polling (GET /api/v1/scans/:scanId)', async () => {
    const app = createTestApp({ RATE_LIMIT_MAX_REQUESTS: '2' });

    for (let i = 0; i < 6; i += 1) {
      const healthRes = await request(app).get('/health');
      expect(healthRes.status).toBe(200);

      // Scan polling returns 404 for unknown ID here, never 429.
      const pollRes = await request(app).get('/api/v1/scans/scn_polling_test');
      expect(pollRes.status).toBe(404);
    }

    // Other scan sub-routes remain subject to rate limiting.
    await request(app).get('/api/v1/scans/scn_polling_test/issues');
    await request(app).get('/api/v1/scans/scn_polling_test/issues');
    const limitedSubroute = await request(app).get(
      '/api/v1/scans/scn_polling_test/issues',
    );
    expect(limitedSubroute.status).toBe(429);
    expect(limitedSubroute.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
  });
});
