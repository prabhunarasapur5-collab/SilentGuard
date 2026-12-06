import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { parseEnv } from '../src/config/env';
import { openDatabase, type SqliteDatabase } from '../src/db/connection';
import { runMigrations } from '../src/db/migrations';
import type { DnsLookupFn } from '../src/services/urlSecurity';
import type { ScanExecutorFn } from '../src/workers/scanWorker';
import type { ScanWorker } from '../src/workers/scanWorker';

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

describe('Async scan lifecycle & baseline rules', () => {
  it('returns 404 for unknown project/scan, enforces 409 active scan conflict, and clamps maxPages', async () => {
    let observedMaxPages = 0;
    let releaseScan!: () => void;
    const scanGate = new Promise<void>((resolve) => {
      releaseScan = resolve;
    });

    const slowExecutor: ScanExecutorFn = async (input) => {
      observedMaxPages = input.options.maxPages;
      await scanGate;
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
              loadTimeMs: 120,
              checkedAt: new Date().toISOString(),
            },
          ],
          internalLinks: [],
          browserErrors: [],
          networkEvents: [],
          checkResults: [],
        },
        pagesChecked: 1,
        requestsChecked: 1,
        rootLoadTimeMs: 120,
        durationMs: 50,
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
      scanExecutor: slowExecutor,
    });
    workers.push(app.locals.scanWorker as ScanWorker);

    const missingProjectScan = await request(app)
      .post('/api/v1/projects/prj_missing/scans')
      .send({});
    expect(missingProjectScan.status).toBe(404);

    const missingScanGet = await request(app).get('/api/v1/scans/scn_missing');
    expect(missingScanGet.status).toBe(404);

    const createdProject = await request(app)
      .post('/api/v1/projects')
      .send({ name: 'Storefront', url: 'https://example.com' });
    const projectId = createdProject.body.project.id as string;

    const startRes = await request(app)
      .post(`/api/v1/projects/${projectId}/scans`)
      .send({ options: { maxPages: 999, captureScreenshots: true } });

    expect(startRes.status).toBe(202);
    expect(startRes.body.scan).toMatchObject({
      id: expect.stringMatching(/^scn_/),
      projectId,
      targetUrl: 'https://example.com',
      status: 'queued',
      scanKind: 'follow_up',
      completedAt: null,
      progress: {
        stage: 'queued',
        percent: 0,
        message: 'Scan queued',
      },
      summary: null,
      error: null,
    });

    // Second concurrent scan must return 409 SCAN_ALREADY_ACTIVE.
    const conflictRes = await request(app)
      .post(`/api/v1/projects/${projectId}/scans`)
      .send({});
    expect(conflictRes.status).toBe(409);
    expect(conflictRes.body.error.code).toBe('SCAN_ALREADY_ACTIVE');

    releaseScan();
    await (app.locals.scanWorker as ScanWorker).waitForIdle();

    expect(observedMaxPages).toBe(10);

    const doneRes = await request(app).get(
      `/api/v1/scans/${startRes.body.scan.id}`,
    );
    expect(doneRes.status).toBe(200);
    expect(doneRes.body.scan.status).toBe('completed');
    expect(doneRes.body.scan.scanKind).toBe('baseline');
    expect(doneRes.body.scan.summary).toMatchObject({
      healthScore: null,
      pagesChecked: 1,
      requestsChecked: 1,
    });
  });

  it('does not establish baseline on a failed first scan; next completed scan becomes baseline and subsequent becomes follow_up', async () => {
    let attempt = 0;
    const executor: ScanExecutorFn = async (input) => {
      attempt += 1;
      if (attempt === 1) {
        throw new Error('Simulated Chromium crash');
      }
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
              loadTimeMs: 100,
              checkedAt: new Date().toISOString(),
            },
          ],
          internalLinks: [],
          browserErrors: [],
          networkEvents: [],
          checkResults: [],
        },
        pagesChecked: 1,
        requestsChecked: 1,
        rootLoadTimeMs: 100,
        durationMs: 25,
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

    const projectRes = await request(app)
      .post('/api/v1/projects')
      .send({ name: 'Storefront', url: 'https://example.com' });
    const projectId = projectRes.body.project.id as string;

    // Scan 1 fails
    const s1 = await request(app).post(`/api/v1/projects/${projectId}/scans`).send({});
    await worker.waitForIdle();
    const s1Get = await request(app).get(`/api/v1/scans/${s1.body.scan.id}`);
    expect(s1Get.body.scan.status).toBe('failed');
    expect(s1Get.body.scan.progress.stage).toBe('failed');
    expect(s1Get.body.scan.error).toEqual({
      code: 'SCAN_FAILED',
      message: 'Simulated Chromium crash',
    });

    const projAfterFail = await request(app).get(`/api/v1/projects/${projectId}`);
    expect(projAfterFail.body.project.latestScan).toBeNull();

    // Scan 2 succeeds -> becomes baseline
    const s2 = await request(app).post(`/api/v1/projects/${projectId}/scans`).send({});
    await worker.waitForIdle();
    const s2Get = await request(app).get(`/api/v1/scans/${s2.body.scan.id}`);
    expect(s2Get.body.scan.status).toBe('completed');
    expect(s2Get.body.scan.scanKind).toBe('baseline');

    // Scan 3 succeeds -> becomes follow_up
    const s3 = await request(app).post(`/api/v1/projects/${projectId}/scans`).send({});
    await worker.waitForIdle();
    const s3Get = await request(app).get(`/api/v1/scans/${s3.body.scan.id}`);
    expect(s3Get.body.scan.status).toBe('completed');
    expect(s3Get.body.scan.scanKind).toBe('follow_up');
  });
});
