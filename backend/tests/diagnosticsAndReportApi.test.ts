import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { parseEnv } from '../src/config/env';
import { openDatabase, type SqliteDatabase } from '../src/db/connection';
import { runMigrations } from '../src/db/migrations';
import type { DiagnosticGeneratorFn } from '../src/diagnostics/types';
import type { DnsLookupFn } from '../src/services/urlSecurity';
import type { ScanExecutorFn, ScanWorker } from '../src/workers/scanWorker';

const openDbs: SqliteDatabase[] = [];
const workers: ScanWorker[] = [];

const publicDns: DnsLookupFn = async () => [
  { address: '93.184.216.34', family: 4 },
];

function createFailingApiExecutor(): ScanExecutorFn {
  return async (input) => {
    const now = new Date().toISOString();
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
            loadTimeMs: 320,
            checkedAt: now,
          },
        ],
        internalLinks: [],
        browserErrors: [],
        networkEvents: [
          {
            url: `${input.targetUrl}/api/products/42`,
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
      rootLoadTimeMs: 320,
      durationMs: 45,
    };
  };
}

afterEach(async () => {
  while (workers.length > 0) {
    await workers.pop()?.shutdown();
  }
  while (openDbs.length > 0) {
    openDbs.pop()?.close();
  }
});

describe('Diagnostic Report API (GET /api/v1/scans/:scanId/report)', () => {
  it('returns 404 for unknown scan, 409 REPORT_NOT_READY while queued/running, and deterministic fallback when GEMINI_API_KEY is unset', async () => {
    let releaseScan!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseScan = resolve;
    });

    const gatedExecutor: ScanExecutorFn = async (input) => {
      await gate;
      return createFailingApiExecutor()(input);
    };

    const env = parseEnv({
      NODE_ENV: 'test',
      DATABASE_PATH: ':memory:',
      GEMINI_API_KEY: '',
    });
    const db = openDatabase(env.databasePath);
    openDbs.push(db);
    runMigrations(db);
    const app = createApp({
      env,
      db,
      dnsLookup: publicDns,
      scanExecutor: gatedExecutor,
    });
    const worker = app.locals.scanWorker as ScanWorker;
    workers.push(worker);

    // 404 for missing scan
    const missingRes = await request(app).get('/api/v1/scans/scn_missing/report');
    expect(missingRes.status).toBe(404);
    expect(missingRes.body.error.code).toBe('NOT_FOUND');

    const projectId = (
      await request(app)
        .post('/api/v1/projects')
        .send({ name: 'Storefront', url: 'https://example.com' })
    ).body.project.id as string;

    const startRes = await request(app)
      .post(`/api/v1/projects/${projectId}/scans`)
      .send({});
    const scanId = startRes.body.scan.id as string;

    // 409 REPORT_NOT_READY while scan is queued/running
    const notReadyRes = await request(app).get(
      `/api/v1/scans/${scanId}/report`,
    );
    expect(notReadyRes.status).toBe(409);
    expect(notReadyRes.body.error.code).toBe('REPORT_NOT_READY');

    releaseScan();
    await worker.waitForIdle();

    const issuesRes = await request(app).get(`/api/v1/scans/${scanId}/issues`);
    const persistedIssueId = issuesRes.body.items[0].id as string;

    const reportRes = await request(app).get(`/api/v1/scans/${scanId}/report`);
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.report).toMatchObject({
      scanId,
      generatedAt: expect.stringMatching(/Z$/),
      summary: expect.stringContaining('1 issue(s)'),
      keyFindings: expect.any(Array),
      likelyCauses: [
        {
          text: expect.any(String),
          confidence: 'high',
          basedOnIssueIds: [persistedIssueId],
        },
      ],
      recommendedActions: expect.any(Array),
      limitations: expect.arrayContaining([
        expect.stringContaining('authentication'),
      ]),
    });
  });

  it('uses injected AI diagnostic generator and strips non-existent issue IDs, while falling back safely if generator throws', async () => {
    const mockedGenerator: DiagnosticGeneratorFn = async (input) => {
      const realId = input.issues[0]?.id ?? '';
      return {
        provider: 'gemini',
        report: {
          scanId: input.scanId,
          generatedAt: new Date().toISOString(),
          summary: 'AI summary grounded in recorded API failure.',
          keyFindings: ['GET /api/products/42 returned HTTP 500.'],
          likelyCauses: [
            {
              text: 'The product API endpoint may be experiencing an unhandled backend error.',
              confidence: 'medium',
              basedOnIssueIds: [realId, 'iss_fabricated_by_llm'],
            },
            {
              text: 'Hallucinated cause without real issue ID.',
              confidence: 'low',
              basedOnIssueIds: ['iss_nonexistent'],
            },
          ],
          recommendedActions: ['Inspect server logs for GET /api/products/42.'],
          limitations: ['Unauthenticated public browser scan only.'],
        },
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
      scanExecutor: createFailingApiExecutor(),
      diagnosticGenerator: mockedGenerator,
    });
    const worker = app.locals.scanWorker as ScanWorker;
    workers.push(worker);

    const projectId = (
      await request(app)
        .post('/api/v1/projects')
        .send({ name: 'Storefront', url: 'https://example.com' })
    ).body.project.id as string;

    const start1 = await request(app)
      .post(`/api/v1/projects/${projectId}/scans`)
      .send({});
    await worker.waitForIdle();

    const scan1Id = start1.body.scan.id as string;
    const issues1 = (await request(app).get(`/api/v1/scans/${scan1Id}/issues`))
      .body.items;
    const realIssueId = issues1[0].id as string;

    const report1 = await request(app).get(`/api/v1/scans/${scan1Id}/report`);
    expect(report1.status).toBe(200);
    expect(report1.body.report.summary).toBe(
      'AI summary grounded in recorded API failure.',
    );
    // Fabricated cause and fabricated issue IDs must be filtered out.
    expect(report1.body.report.likelyCauses).toEqual([
      {
        text: 'The product API endpoint may be experiencing an unhandled backend error.',
        confidence: 'medium',
        basedOnIssueIds: [realIssueId],
      },
    ]);

    // Now test generator throwing -> scan must still complete and fall back cleanly.
    const db2 = openDatabase(':memory:');
    openDbs.push(db2);
    runMigrations(db2);
    const throwingApp = createApp({
      env,
      db: db2,
      dnsLookup: publicDns,
      scanExecutor: createFailingApiExecutor(),
      diagnosticGenerator: async () => {
        throw new Error('Gemini 503 Unavailable');
      },
    });
    const worker2 = throwingApp.locals.scanWorker as ScanWorker;
    workers.push(worker2);

    const p2 = (
      await request(throwingApp)
        .post('/api/v1/projects')
        .send({ name: 'Storefront 2', url: 'https://example.com' })
    ).body.project.id as string;

    const start2 = await request(throwingApp)
      .post(`/api/v1/projects/${p2}/scans`)
      .send({});
    await worker2.waitForIdle();
    const scan2Id = start2.body.scan.id as string;

    const scan2Status = await request(throwingApp).get(
      `/api/v1/scans/${scan2Id}`,
    );
    expect(scan2Status.body.scan.status).toBe('completed');

    const fallbackReport = await request(throwingApp).get(
      `/api/v1/scans/${scan2Id}/report`,
    );
    expect(fallbackReport.status).toBe(200);
    expect(fallbackReport.body.report.limitations).toEqual(
      expect.arrayContaining([
        expect.stringContaining('deterministic mode'),
      ]),
    );
  });
});
