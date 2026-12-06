import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { parseEnv } from '../src/config/env';
import { openDatabase, type SqliteDatabase } from '../src/db/connection';
import { runMigrations } from '../src/db/migrations';
import type { DnsLookupFn } from '../src/services/urlSecurity';

const openDbs: SqliteDatabase[] = [];

const mockDnsLookup: DnsLookupFn = async (hostname: string) => {
  if (hostname === 'private.example.com') {
    return [{ address: '10.10.0.5', family: 4 }];
  }
  return [{ address: '93.184.216.34', family: 4 }];
};

function createTestContext() {
  const env = parseEnv({
    NODE_ENV: 'test',
    DATABASE_PATH: ':memory:',
  });
  const db = openDatabase(env.databasePath);
  openDbs.push(db);
  runMigrations(db);
  const app = createApp({ env, db, dnsLookup: mockDnsLookup });
  return { app, db };
}

afterEach(() => {
  while (openDbs.length > 0) {
    openDbs.pop()?.close();
  }
});

describe('Projects API (/api/v1/projects)', () => {
  it('creates a project with valid payload and returns 201', async () => {
    const { app } = createTestContext();
    const res = await request(app)
      .post('/api/v1/projects')
      .send({ name: '  Storefront  ', url: 'https://example.com' });

    expect(res.status).toBe(201);
    expect(res.body.project).toEqual({
      id: expect.stringMatching(/^prj_/),
      name: 'Storefront',
      url: 'https://example.com',
      createdAt: expect.stringMatching(/Z$/),
      updatedAt: expect.stringMatching(/Z$/),
      checksCount: 0,
      latestScan: null,
    });
  });

  it('rejects invalid project payloads and SSRF targets with 400 VALIDATION_ERROR', async () => {
    const { app } = createTestContext();

    const cases = [
      { name: '', url: 'https://example.com' },
      { name: 'A'.repeat(81), url: 'https://example.com' },
      { name: 'Storefront', url: 'ftp://example.com' },
      { name: 'Storefront', url: 'http://localhost:3000' },
      { name: 'Storefront', url: 'http://127.0.0.1' },
      { name: 'Storefront', url: 'http://169.254.169.254/latest/meta-data/' },
      { name: 'Storefront', url: 'https://private.example.com' },
    ];

    for (const payload of cases) {
      const res = await request(app).post('/api/v1/projects').send(payload);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(Array.isArray(res.body.error.details)).toBe(true);
      expect(res.body.error.requestId).toMatch(/^req_/);
    }
  });

  it('lists projects with pagination and validates pagination query params', async () => {
    const { app } = createTestContext();

    for (let i = 1; i <= 3; i += 1) {
      await request(app)
        .post('/api/v1/projects')
        .send({ name: `Project ${i}`, url: `https://site${i}.example.com` });
    }

    const page1 = await request(app).get('/api/v1/projects?limit=2&offset=0');
    expect(page1.status).toBe(200);
    expect(page1.body.items).toHaveLength(2);
    expect(page1.body.pagination).toEqual({ limit: 2, offset: 0, total: 3 });

    const page2 = await request(app).get('/api/v1/projects?limit=2&offset=2');
    expect(page2.status).toBe(200);
    expect(page2.body.items).toHaveLength(1);
    expect(page2.body.pagination).toEqual({ limit: 2, offset: 2, total: 3 });

    const badPagination = await request(app).get(
      '/api/v1/projects?limit=0&offset=-1',
    );
    expect(badPagination.status).toBe(400);
    expect(badPagination.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('gets one project by ID and returns 404 when missing', async () => {
    const { app, db } = createTestContext();

    const created = await request(app)
      .post('/api/v1/projects')
      .send({ name: 'Storefront', url: 'https://example.com' });
    const projectId = created.body.project.id as string;

    const getRes = await request(app).get(`/api/v1/projects/${projectId}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.project.id).toBe(projectId);
    expect(getRes.body.project.latestScan).toBeNull();

    // A failed scan must not populate latestScan.
    db.prepare(
      `INSERT INTO scans (id, project_id, target_url, status, scan_kind, started_at, completed_at, progress_stage, progress_percent, progress_message)
       VALUES (?, ?, ?, 'failed', 'baseline', '2026-12-04T15:00:00.000Z', '2026-12-04T15:01:00.000Z', 'failed', 100, 'Failed')`,
    ).run('scn_failed', projectId, 'https://example.com');

    const afterFailed = await request(app).get(`/api/v1/projects/${projectId}`);
    expect(afterFailed.body.project.latestScan).toBeNull();

    // A completed scan populates latestScan with healthScore: null.
    db.prepare(
      `INSERT INTO scans (id, project_id, target_url, status, scan_kind, started_at, completed_at, progress_stage, progress_percent, progress_message, health_score)
       VALUES (?, ?, ?, 'completed', 'baseline', '2026-12-04T15:10:00.000Z', '2026-12-04T15:12:00.000Z', 'completed', 100, 'Completed', NULL)`,
    ).run('scn_done', projectId, 'https://example.com');

    const afterCompleted = await request(app).get(
      `/api/v1/projects/${projectId}`,
    );
    expect(afterCompleted.body.project.latestScan).toEqual({
      id: 'scn_done',
      status: 'completed',
      healthScore: null,
      completedAt: '2026-12-04T15:12:00.000Z',
    });

    const missingRes = await request(app).get('/api/v1/projects/prj_unknown');
    expect(missingRes.status).toBe(404);
    expect(missingRes.body.error.code).toBe('NOT_FOUND');
  });
});
