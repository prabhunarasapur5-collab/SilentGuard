import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { parseEnv } from '../src/config/env';
import { openDatabase, type SqliteDatabase } from '../src/db/connection';
import { runMigrations } from '../src/db/migrations';
import type { DnsLookupFn } from '../src/services/urlSecurity';
import type { ScanExecutorFn, ScanWorker } from '../src/workers/scanWorker';

const openDbs: SqliteDatabase[] = [];
const workers: ScanWorker[] = [];

const publicDns: DnsLookupFn = async () => [
  { address: '93.184.216.34', family: 4 },
];

afterEach(async () => {
  while (workers.length > 0) {
    await workers.pop()?.shutdown();
  }
  while (openDbs.length > 0) {
    openDbs.pop()?.close();
  }
});

describe('Scan Issues & Project Scan History APIs', () => {
  it('returns 404 for unknown scan/project and supports filtering, pagination, and newest-first history', async () => {
    let runIndex = 0;
    const executor: ScanExecutorFn = async (input) => {
      runIndex += 1;
      const now = new Date().toISOString();

      if (runIndex === 1) {
        // Baseline scan: 1 API 500 (high) + 1 broken link (medium)
        return {
          telemetry: {
            targetUrl: input.targetUrl,
            pages: [
              {
                url: input.targetUrl,
                normalizedUrl: `${input.targetUrl}/`,
                isRoot: true,
                httpStatus: 200,
                loadSuccess: true,
                loadTimeMs: 400,
                checkedAt: now,
              },
            ],
            internalLinks: [
              {
                sourcePageUrl: `${input.targetUrl}/`,
                destinationUrl: `${input.targetUrl}/missing`,
                httpStatus: 404,
                checkedAt: now,
              },
            ],
            browserErrors: [],
            networkEvents: [
              {
                url: `${input.targetUrl}/api/orders`,
                method: 'GET',
                initiatingPageUrl: `${input.targetUrl}/`,
                isFirstParty: true,
                httpStatus: 500,
                timestamp: now,
              },
            ],
            checkResults: [],
          },
          pagesChecked: 1,
          requestsChecked: 3,
          rootLoadTimeMs: 400,
          durationMs: 40,
        };
      }

      // Follow-up scan: keeps API 500 (persistent), resolves broken link, adds uncaught JS error (new, high)
      return {
        telemetry: {
          targetUrl: input.targetUrl,
          pages: [
            {
              url: input.targetUrl,
              normalizedUrl: `${input.targetUrl}/`,
              isRoot: true,
              httpStatus: 200,
              loadSuccess: true,
              loadTimeMs: 450,
              checkedAt: now,
            },
          ],
          internalLinks: [],
          browserErrors: [
            {
              kind: 'pageerror',
              pageUrl: `${input.targetUrl}/`,
              message: 'ReferenceError: foo is not defined',
              isFirstParty: true,
              isExtension: false,
              timestamp: now,
            },
          ],
          networkEvents: [
            {
              url: `${input.targetUrl}/api/orders`,
              method: 'GET',
              initiatingPageUrl: `${input.targetUrl}/`,
              isFirstParty: true,
              httpStatus: 500,
              timestamp: now,
            },
          ],
          checkResults: [],
        },
        pagesChecked: 1,
        requestsChecked: 2,
        rootLoadTimeMs: 450,
        durationMs: 35,
      };
    };

    const env = parseEnv({ NODE_ENV: 'test', DATABASE_PATH: ':memory:' });
    const db = openDatabase(env.databasePath);
    openDbs.push(db);
    runMigrations(db);
    const app = createApp({
      env,
      db,
      dnsLookup: publicDns,
      scanExecutor: executor,
    });
    const worker = app.locals.scanWorker as ScanWorker;
    workers.push(worker);

    expect((await request(app).get('/api/v1/scans/scn_missing/issues')).status).toBe(404);
    expect((await request(app).get('/api/v1/projects/prj_missing/scans')).status).toBe(404);

    const projectRes = await request(app)
      .post('/api/v1/projects')
      .send({ name: 'Storefront', url: 'https://example.com' });
    const projectId = projectRes.body.project.id as string;

    const s1 = await request(app).post(`/api/v1/projects/${projectId}/scans`).send({});
    await worker.waitForIdle();
    const scan1Id = s1.body.scan.id as string;

    const s2 = await request(app).post(`/api/v1/projects/${projectId}/scans`).send({});
    await worker.waitForIdle();
    const scan2Id = s2.body.scan.id as string;

    // Scan 2 issues: 1 persistent + 1 new, both high severity
    const allIssues = await request(app).get(`/api/v1/scans/${scan2Id}/issues`);
    expect(allIssues.status).toBe(200);
    expect(allIssues.body.pagination).toEqual({ limit: 50, offset: 0, total: 2 });
    expect(allIssues.body.items).toHaveLength(2);

    const newOnly = await request(app).get(
      `/api/v1/scans/${scan2Id}/issues?status=new`,
    );
    expect(newOnly.status).toBe(200);
    expect(newOnly.body.pagination.total).toBe(1);
    expect(newOnly.body.items[0].category).toBe('browser_error');
    expect(newOnly.body.items[0].status).toBe('new');

    const persistentOnly = await request(app).get(
      `/api/v1/scans/${scan2Id}/issues?status=persistent&severity=high`,
    );
    expect(persistentOnly.status).toBe(200);
    expect(persistentOnly.body.pagination.total).toBe(1);
    expect(persistentOnly.body.items[0].category).toBe('api_failure');
    expect(persistentOnly.body.items[0].status).toBe('persistent');

    const paged = await request(app).get(
      `/api/v1/scans/${scan2Id}/issues?limit=1&offset=1`,
    );
    expect(paged.status).toBe(200);
    expect(paged.body.items).toHaveLength(1);
    expect(paged.body.pagination).toEqual({ limit: 1, offset: 1, total: 2 });

    const invalidFilter = await request(app).get(
      `/api/v1/scans/${scan2Id}/issues?severity=invalid`,
    );
    expect(invalidFilter.status).toBe(400);
    expect(invalidFilter.body.error.code).toBe('VALIDATION_ERROR');

    // Scan history ordered newest-first, without issue evidence
    const history = await request(app).get(
      `/api/v1/projects/${projectId}/scans?limit=10&offset=0`,
    );
    expect(history.status).toBe(200);
    expect(history.body.pagination).toEqual({ limit: 10, offset: 0, total: 2 });
    expect(history.body.items.map((s: { id: string }) => s.id)).toEqual([
      scan2Id,
      scan1Id,
    ]);
    expect(history.body.items[0].summary.healthScore).toBeNull();
    expect(history.body.items[0].issues).toBeUndefined();
  });
});
