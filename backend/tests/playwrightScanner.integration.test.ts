import http from 'node:http';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { parseEnv } from '../src/config/env';
import { openDatabase, type SqliteDatabase } from '../src/db/connection';
import { runMigrations } from '../src/db/migrations';
import { IssueRepository } from '../src/db/repositories/issueRepository';
import { ScanRepository } from '../src/db/repositories/scanRepository';
import { runPlaywrightScan } from '../src/scanner/playwrightRunner';
import type { ScanWorker } from '../src/workers/scanWorker';

let fixtureServer: http.Server;
let fixtureBaseUrl: string;

const openDbs: SqliteDatabase[] = [];
const workers: ScanWorker[] = [];

beforeAll(async () => {
  fixtureServer = http.createServer((req, res) => {
    const reqPath = req.url ?? '/';

    if (reqPath === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html>
        <html>
          <head><title>SilentGuard Fixture</title></head>
          <body>
            <h1>Fixture Store</h1>
            <div data-testid="price">Unavailable</div>
            <a href="/about">About</a>
            <a href="/missing-page">Broken Link</a>
            <script>
              fetch('/api/broken').catch(() => {});
              fetch('http://169.254.169.254/latest/meta-data/').catch(() => {});
              setTimeout(() => {
                throw new Error('Uncaught fixture exception');
              }, 20);
            </script>
          </body>
        </html>`);
      return;
    }

    if (reqPath === '/about') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<html><body><p>About page</p></body></html>');
      return;
    }

    if (reqPath === '/api/broken') {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Database offline' }));
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<html><body><h1>Not Found</h1></body></html>');
  });

  await new Promise<void>((resolve) => {
    fixtureServer.listen(0, '127.0.0.1', () => {
      const addr = fixtureServer.address();
      if (addr && typeof addr === 'object') {
        fixtureBaseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve) => {
    fixtureServer.close(() => resolve());
  });
});

afterEach(async () => {
  while (workers.length > 0) {
    await workers.pop()?.shutdown();
  }
  while (openDbs.length > 0) {
    openDbs.pop()?.close();
  }
});

async function pollUntilTerminal(
  app: ReturnType<typeof createApp>,
  scanId: string,
  timeoutMs = 25000,
) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await request(app).get(`/api/v1/scans/${scanId}`);
    expect(res.status).toBe(200);
    const status = res.body.scan.status as string;
    if (status === 'completed' || status === 'failed' || status === 'cancelled') {
      return res.body.scan;
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for scan ${scanId} to complete`);
}

describe('Playwright scanner end-to-end integration', () => {
  it('scans a local fixture, detects real browser/API/link/assertion failures, tracks notEvaluatedCheckIds, and produces stable fingerprints', async () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      DATABASE_PATH: ':memory:',
      SCAN_MAX_PAGES_DEFAULT: '8',
      SCAN_MAX_PAGES_LIMIT: '10',
      SCAN_PAGE_TIMEOUT_MS: '15000',
      SCAN_TOTAL_TIMEOUT_MS: '45000',
    });
    const db = openDatabase(env.databasePath);
    openDbs.push(db);
    runMigrations(db);

    const app = createApp({
      env,
      db,
      allowLoopbackForTest: true,
    });
    workers.push(app.locals.scanWorker as ScanWorker);

    // 1. Register fixture project
    const createProject = await request(app)
      .post('/api/v1/projects')
      .send({ name: 'Local Fixture', url: fixtureBaseUrl });
    expect(createProject.status).toBe(201);
    const projectId = createProject.body.project.id as string;

    // 2. Configure one failing check on '/' and one check on the 404 route '/missing-page'
    const putChecks = await request(app)
      .put(`/api/v1/projects/${projectId}/checks`)
      .send({
        checks: [
          {
            type: 'text_present',
            name: 'Price shows currency',
            pageUrl: `${fixtureBaseUrl}/`,
            selector: '[data-testid="price"]',
            expectedText: '₹',
            severity: 'high',
            enabled: true,
          },
          {
            type: 'text_present',
            name: 'Missing page heading',
            pageUrl: `${fixtureBaseUrl}/missing-page`,
            expectedText: 'Welcome',
            severity: 'medium',
            enabled: true,
          },
        ],
      });
    expect(putChecks.status).toBe(200);
    const missingPageCheckId = putChecks.body.items[1].id as string;

    // 3. Start first scan (202) and verify 409 conflict while active
    const start1 = await request(app)
      .post(`/api/v1/projects/${projectId}/scans`)
      .send({});
    expect(start1.status).toBe(202);
    const scan1Id = start1.body.scan.id as string;

    const conflict = await request(app)
      .post(`/api/v1/projects/${projectId}/scans`)
      .send({});
    expect(conflict.status).toBe(409);

    // 4. Poll until scan 1 completes
    const scan1 = await pollUntilTerminal(app, scan1Id);
    expect(scan1.status).toBe('completed');
    expect(scan1.scanKind).toBe('baseline');
    expect(scan1.summary.healthScore).toBeNull();
    expect(scan1.summary.pagesChecked).toBeGreaterThanOrEqual(2);

    const issueRepo = new IssueRepository(db);
    const scanRepo = new ScanRepository(db);

    const issues1 = issueRepo.listByScanId(scan1Id);
    const metadata1 = scanRepo.findMetadataById(scan1Id);

    expect(metadata1).not.toBeNull();
    expect(typeof metadata1?.loadTimeMs).toBe('number');
    expect(metadata1?.notEvaluatedCheckIds).toContain(missingPageCheckId);
    expect(metadata1?.unreachableUrls).toContain(`${fixtureBaseUrl}/missing-page`);

    const categories1 = issues1.map((i) => i.category);
    expect(categories1).toContain('api_failure');
    expect(categories1).toContain('broken_link');
    expect(categories1).toContain('browser_error');
    expect(categories1).toContain('assertion_failure');

    // Only the evaluated '/' check should create an assertion_failure (not the 404 '/missing-page' check).
    const assertionFailures = issues1.filter(
      (i) => i.category === 'assertion_failure',
    );
    expect(assertionFailures).toHaveLength(1);
    expect(assertionFailures[0]?.pageUrl).toBe(`${fixtureBaseUrl}/`);

    // Verify cloud metadata SSRF attempt was blocked by Playwright route interception (not completed).
    const ssrfBlockedIssue = issues1.find((i) =>
      i.evidence.some((e) => e.url?.includes('169.254.169.254')),
    );
    // Third-party SSRF fetch is non-first-party, so it wasn't promoted to a first-party defect
    // and never reached 169.254.169.254.
    expect(ssrfBlockedIssue).toBeUndefined();

    // 5. Run a second scan and verify follow_up + matching fingerprints
    const start2 = await request(app)
      .post(`/api/v1/projects/${projectId}/scans`)
      .send({});
    expect(start2.status).toBe(202);
    const scan2Id = start2.body.scan.id as string;

    const scan2 = await pollUntilTerminal(app, scan2Id);
    expect(scan2.status).toBe('completed');
    expect(scan2.scanKind).toBe('follow_up');

    const issues2 = issueRepo.listByScanId(scan2Id);
    const fps1 = new Set(issues1.map((i) => i.fingerprint));
    const fps2 = new Set(issues2.map((i) => i.fingerprint));
    expect(fps2).toEqual(fps1);
  }, 45000);

  it('blocks SSRF metadata subresource requests inside Playwright route interception', async () => {
    const scanResult = await runPlaywrightScan({
      targetUrl: fixtureBaseUrl,
      options: {
        maxPages: 2,
        checkInternalLinks: false,
        captureScreenshots: false,
      },
      checks: [],
      limits: {
        maxDepth: 1,
        pageTimeoutMs: 10000,
        totalTimeoutMs: 25000,
        maxRequestsPerScan: 100,
        maxLinksToCheck: 10,
      },
      security: {
        allowLoopbackForTest: true,
      },
    });

    const blockedMetadataEvent = scanResult.telemetry.networkEvents.find(
      (ev) =>
        ev.url.includes('169.254.169.254') &&
        ev.failureText === 'Blocked by SSRF policy',
    );
    expect(blockedMetadataEvent).toBeDefined();
  }, 30000);
});
