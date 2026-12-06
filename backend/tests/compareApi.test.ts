import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { parseEnv } from '../src/config/env';
import { openDatabase, type SqliteDatabase } from '../src/db/connection';
import { runMigrations } from '../src/db/migrations';
import type { DnsLookupFn } from '../src/services/urlSecurity';

const openDbs: SqliteDatabase[] = [];

const publicDns: DnsLookupFn = async () => [
  { address: '93.184.216.34', family: 4 },
];

function createTestContext() {
  const env = parseEnv({ NODE_ENV: 'test', DATABASE_PATH: ':memory:' });
  const db = openDatabase(env.databasePath);
  openDbs.push(db);
  runMigrations(db);
  const app = createApp({ env, db, dnsLookup: publicDns });
  return { app, db };
}

function seedCompletedScan(
  db: SqliteDatabase,
  params: {
    id: string;
    projectId: string;
    scanKind: 'baseline' | 'follow_up';
    startedAt: string;
    completedAt: string;
    loadTimeMs: number | null;
    unreachableUrls?: string[];
    notEvaluatedCheckIds?: string[];
  },
) {
  db.prepare(
    `INSERT INTO scans (
       id, project_id, target_url, status, scan_kind, started_at, completed_at,
       progress_stage, progress_percent, progress_message, health_score,
       root_load_time_ms, unreachable_urls_json, not_evaluated_check_ids_json
     ) VALUES (?, ?, 'https://example.com', 'completed', ?, ?, ?, 'completed', 100, 'Scan completed', NULL, ?, ?, ?)`,
  ).run(
    params.id,
    params.projectId,
    params.scanKind,
    params.startedAt,
    params.completedAt,
    params.loadTimeMs,
    JSON.stringify(params.unreachableUrls ?? []),
    JSON.stringify(params.notEvaluatedCheckIds ?? []),
  );
}

function seedIssue(
  db: SqliteDatabase,
  params: {
    id: string;
    scanId: string;
    ruleId: string;
    fingerprint: string;
    title: string;
    category: string;
    severity: string;
    pageUrl: string;
  },
) {
  db.prepare(
    `INSERT INTO issues (
       id, scan_id, rule_id, fingerprint, title, description, category, severity,
       confidence, status, page_url, observed_at, suggested_investigation, diagnostic
     ) VALUES (?, ?, ?, ?, ?, 'Desc', ?, ?, 'high', 'new', ?, '2026-12-06T08:00:00.000Z', 'Check logs', NULL)`,
  ).run(
    params.id,
    params.scanId,
    params.ruleId,
    params.fingerprint,
    params.title,
    params.category,
    params.severity,
    params.pageUrl,
  );
}

afterEach(() => {
  while (openDbs.length > 0) {
    openDbs.pop()?.close();
  }
});

describe('Scan Comparison API (GET /api/v1/scans/:scanId/compare)', () => {
  it('validates against query param, 404 missing scans, and 409 incomplete or cross-project scans', async () => {
    const { app, db } = createTestContext();

    const p1 = (
      await request(app)
        .post('/api/v1/projects')
        .send({ name: 'P1', url: 'https://one.example.com' })
    ).body.project.id as string;

    const p2 = (
      await request(app)
        .post('/api/v1/projects')
        .send({ name: 'P2', url: 'https://two.example.com' })
    ).body.project.id as string;

    seedCompletedScan(db, {
      id: 'scn_p1_a',
      projectId: p1,
      scanKind: 'baseline',
      startedAt: '2026-12-06T08:00:00.000Z',
      completedAt: '2026-12-06T08:01:00.000Z',
      loadTimeMs: 1000,
    });
    seedCompletedScan(db, {
      id: 'scn_p2_a',
      projectId: p2,
      scanKind: 'baseline',
      startedAt: '2026-12-06T08:00:00.000Z',
      completedAt: '2026-12-06T08:01:00.000Z',
      loadTimeMs: 1000,
    });

    db.prepare(
      `INSERT INTO scans (id, project_id, target_url, status, scan_kind, started_at, progress_stage, progress_percent, progress_message)
       VALUES ('scn_p1_running', ?, 'https://one.example.com', 'running', 'follow_up', '2026-12-06T08:05:00.000Z', 'checking_pages', 30, 'Running')`,
    ).run(p1);

    // Missing against
    const missingAgainst = await request(app).get(
      '/api/v1/scans/scn_p1_a/compare',
    );
    expect(missingAgainst.status).toBe(400);
    expect(missingAgainst.body.error.code).toBe('VALIDATION_ERROR');

    // Unknown scan / baseline
    expect(
      (await request(app).get('/api/v1/scans/scn_nope/compare?against=scn_p1_a'))
        .status,
    ).toBe(404);
    expect(
      (await request(app).get('/api/v1/scans/scn_p1_a/compare?against=scn_nope'))
        .status,
    ).toBe(404);

    // Cross-project mismatch -> 409 CONFLICT
    const crossProject = await request(app).get(
      '/api/v1/scans/scn_p1_a/compare?against=scn_p2_a',
    );
    expect(crossProject.status).toBe(409);
    expect(crossProject.body.error.code).toBe('CONFLICT');

    // Incomplete scan -> 409 CONFLICT
    const incomplete = await request(app).get(
      '/api/v1/scans/scn_p1_running/compare?against=scn_p1_a',
    );
    expect(incomplete.status).toBe(409);
    expect(incomplete.body.error.code).toBe('CONFLICT');
  });

  it('classifies new, resolved, persistent, and unknown issues accurately and computes loadTimeMs deltas safely', async () => {
    const { app, db } = createTestContext();

    const projectId = (
      await request(app)
        .post('/api/v1/projects')
        .send({ name: 'Storefront', url: 'https://example.com' })
    ).body.project.id as string;

    const checksRes = await request(app)
      .put(`/api/v1/projects/${projectId}/checks`)
      .send({
        checks: [
          {
            type: 'text_present',
            name: 'Cart total visible',
            pageUrl: 'https://example.com/cart',
            expectedText: 'Total',
            severity: 'high',
            enabled: true,
          },
        ],
      });
    const cartCheckId = checksRes.body.items[0].id as string;

    seedCompletedScan(db, {
      id: 'scn_base',
      projectId,
      scanKind: 'baseline',
      startedAt: '2026-12-06T08:00:00.000Z',
      completedAt: '2026-12-06T08:01:00.000Z',
      loadTimeMs: 1400,
    });
    seedCompletedScan(db, {
      id: 'scn_curr',
      projectId,
      scanKind: 'follow_up',
      startedAt: '2026-12-06T09:00:00.000Z',
      completedAt: '2026-12-06T09:01:00.000Z',
      loadTimeMs: 1800,
      unreachableUrls: ['https://example.com/down-page'],
      notEvaluatedCheckIds: [cartCheckId],
    });

    // Baseline issues
    seedIssue(db, {
      id: 'iss_b_persist',
      scanId: 'scn_base',
      ruleId: 'SG-API-001',
      fingerprint: 'sha256:persist',
      title: 'API 500',
      category: 'api_failure',
      severity: 'high',
      pageUrl: 'https://example.com/',
    });
    seedIssue(db, {
      id: 'iss_b_resolved',
      scanId: 'scn_base',
      ruleId: 'SG-LINK-001',
      fingerprint: 'sha256:resolved',
      title: 'Broken link fixed',
      category: 'broken_link',
      severity: 'medium',
      pageUrl: 'https://example.com/about',
    });
    seedIssue(db, {
      id: 'iss_b_unknown_unreach',
      scanId: 'scn_base',
      ruleId: 'SG-CONSOLE-001',
      fingerprint: 'sha256:unknown_unreach',
      title: 'Console error on down page',
      category: 'browser_error',
      severity: 'medium',
      pageUrl: 'https://example.com/down-page',
    });
    seedIssue(db, {
      id: 'iss_b_unknown_check',
      scanId: 'scn_base',
      ruleId: 'SG-CHECK-001',
      fingerprint: 'sha256:unknown_check',
      title: 'Cart check failed',
      category: 'assertion_failure',
      severity: 'high',
      pageUrl: 'https://example.com/cart',
    });

    // Current issues
    seedIssue(db, {
      id: 'iss_c_persist',
      scanId: 'scn_curr',
      ruleId: 'SG-API-001',
      fingerprint: 'sha256:persist',
      title: 'API 500',
      category: 'api_failure',
      severity: 'high',
      pageUrl: 'https://example.com/',
    });
    seedIssue(db, {
      id: 'iss_c_new',
      scanId: 'scn_curr',
      ruleId: 'SG-BROWSER-001',
      fingerprint: 'sha256:new',
      title: 'New JS crash',
      category: 'browser_error',
      severity: 'high',
      pageUrl: 'https://example.com/',
    });

    const compareRes = await request(app).get(
      '/api/v1/scans/scn_curr/compare?against=scn_base',
    );
    expect(compareRes.status).toBe(200);
    const cmp = compareRes.body.comparison;

    expect(cmp.projectId).toBe(projectId);
    expect(cmp.baselineScanId).toBe('scn_base');
    expect(cmp.currentScanId).toBe('scn_curr');
    expect(cmp.issueCounts).toEqual({
      new: 1,
      resolved: 1,
      persistent: 1,
      unknown: 2,
    });
    expect(cmp.healthScore).toEqual({
      before: null,
      after: null,
      delta: null,
    });
    expect(cmp.performance.loadTimeMs).toEqual({
      before: 1400,
      after: 1800,
      delta: 400,
      deltaPercent: 28.57,
    });

    expect(cmp.newIssues.map((i: { fingerprint: string }) => i.fingerprint)).toEqual([
      'sha256:new',
    ]);
    expect(cmp.newIssues[0].status).toBe('new');

    expect(
      cmp.resolvedIssues.map((i: { fingerprint: string }) => i.fingerprint),
    ).toEqual(['sha256:resolved']);
    expect(cmp.resolvedIssues[0].status).toBe('resolved');

    expect(
      cmp.persistentIssues.map((i: { fingerprint: string }) => i.fingerprint),
    ).toEqual(['sha256:persist']);
    expect(cmp.persistentIssues[0].status).toBe('persistent');

    expect(
      cmp.unknownIssues.map((i: { fingerprint: string }) => i.fingerprint),
    ).toEqual(['sha256:unknown_check', 'sha256:unknown_unreach']);

    // Missing loadTimeMs returns null instead of fabricating a delta.
    seedCompletedScan(db, {
      id: 'scn_no_timing',
      projectId,
      scanKind: 'follow_up',
      startedAt: '2026-12-06T10:00:00.000Z',
      completedAt: '2026-12-06T10:01:00.000Z',
      loadTimeMs: null,
    });
    const nullTimingRes = await request(app).get(
      '/api/v1/scans/scn_no_timing/compare?against=scn_base',
    );
    expect(nullTimingRes.status).toBe(200);
    expect(nullTimingRes.body.comparison.performance.loadTimeMs).toBeNull();

    // Zero baseline loadTimeMs yields deltaPercent: null.
    seedCompletedScan(db, {
      id: 'scn_zero_base',
      projectId,
      scanKind: 'follow_up',
      startedAt: '2026-12-06T11:00:00.000Z',
      completedAt: '2026-12-06T11:01:00.000Z',
      loadTimeMs: 0,
    });
    const zeroBaseRes = await request(app).get(
      '/api/v1/scans/scn_curr/compare?against=scn_zero_base',
    );
    expect(zeroBaseRes.status).toBe(200);
    expect(zeroBaseRes.body.comparison.performance.loadTimeMs).toEqual({
      before: 0,
      after: 1800,
      delta: 1800,
      deltaPercent: null,
    });
  });
});
