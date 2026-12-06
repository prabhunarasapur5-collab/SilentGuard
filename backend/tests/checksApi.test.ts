import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { parseEnv } from '../src/config/env';
import { openDatabase, type SqliteDatabase } from '../src/db/connection';
import { runMigrations } from '../src/db/migrations';
import type { DnsLookupFn } from '../src/services/urlSecurity';

const openDbs: SqliteDatabase[] = [];

const mockDnsLookup: DnsLookupFn = async () => [
  { address: '93.184.216.34', family: 4 },
];

async function setupProject() {
  const env = parseEnv({
    NODE_ENV: 'test',
    DATABASE_PATH: ':memory:',
  });
  const db = openDatabase(env.databasePath);
  openDbs.push(db);
  runMigrations(db);
  const app = createApp({ env, db, dnsLookup: mockDnsLookup });

  const createRes = await request(app)
    .post('/api/v1/projects')
    .send({ name: 'Storefront', url: 'https://example.com' });

  return { app, projectId: createRes.body.project.id as string };
}

afterEach(() => {
  while (openDbs.length > 0) {
    openDbs.pop()?.close();
  }
});

describe('Configured Assertions API (/api/v1/projects/:projectId/checks)', () => {
  it('returns 404 for unknown project on GET and PUT checks', async () => {
    const { app } = await setupProject();

    const getRes = await request(app).get('/api/v1/projects/prj_missing/checks');
    expect(getRes.status).toBe(404);
    expect(getRes.body.error.code).toBe('NOT_FOUND');

    const putRes = await request(app)
      .put('/api/v1/projects/prj_missing/checks')
      .send({ checks: [] });
    expect(putRes.status).toBe(404);
    expect(putRes.body.error.code).toBe('NOT_FOUND');
  });

  it('saves valid text_present and element_visible checks, replaces atomically, and updates checksCount', async () => {
    const { app, projectId } = await setupProject();

    const initialGet = await request(app).get(
      `/api/v1/projects/${projectId}/checks`,
    );
    expect(initialGet.status).toBe(200);
    expect(initialGet.body).toEqual({ items: [] });

    const putRes = await request(app)
      .put(`/api/v1/projects/${projectId}/checks`)
      .send({
        checks: [
          {
            type: 'text_present',
            name: 'Product page shows a price',
            pageUrl: 'https://example.com/products/42',
            selector: "[data-testid='product-price']",
            expectedText: '₹',
            severity: 'high',
            enabled: true,
          },
          {
            type: 'text_present',
            name: 'Home page welcome banner',
            pageUrl: 'https://example.com',
            expectedText: 'Welcome',
          },
          {
            type: 'element_visible',
            name: 'Checkout button is visible',
            pageUrl: 'https://example.com/cart',
            selector: "[data-testid='checkout-button']",
            severity: 'medium',
            enabled: false,
          },
        ],
      });

    expect(putRes.status).toBe(200);
    expect(putRes.body.items).toHaveLength(3);
    expect(putRes.body.items[0]).toEqual({
      id: expect.stringMatching(/^chk_/),
      type: 'text_present',
      name: 'Product page shows a price',
      pageUrl: 'https://example.com/products/42',
      selector: "[data-testid='product-price']",
      expectedText: '₹',
      severity: 'high',
      enabled: true,
    });
    expect(putRes.body.items[1]).toEqual({
      id: expect.stringMatching(/^chk_/),
      type: 'text_present',
      name: 'Home page welcome banner',
      pageUrl: 'https://example.com',
      expectedText: 'Welcome',
      severity: 'medium',
      enabled: true,
    });
    expect(putRes.body.items[2]).toEqual({
      id: expect.stringMatching(/^chk_/),
      type: 'element_visible',
      name: 'Checkout button is visible',
      pageUrl: 'https://example.com/cart',
      selector: "[data-testid='checkout-button']",
      severity: 'medium',
      enabled: false,
    });

    const projectRes = await request(app).get(`/api/v1/projects/${projectId}`);
    expect(projectRes.body.project.checksCount).toBe(3);

    // Replace existing checks atomically with 1 check.
    const replaceRes = await request(app)
      .put(`/api/v1/projects/${projectId}/checks`)
      .send({
        checks: [
          {
            type: 'element_visible',
            name: 'Header visible',
            pageUrl: 'https://example.com/',
            selector: 'header',
          },
        ],
      });

    expect(replaceRes.status).toBe(200);
    expect(replaceRes.body.items).toHaveLength(1);

    const projectAfterReplace = await request(app).get(
      `/api/v1/projects/${projectId}`,
    );
    expect(projectAfterReplace.body.project.checksCount).toBe(1);
  });

  it('rejects cross-origin checks, >20 checks, and invalid type-specific fields', async () => {
    const { app, projectId } = await setupProject();

    // Cross-origin pageUrl
    const crossOrigin = await request(app)
      .put(`/api/v1/projects/${projectId}/checks`)
      .send({
        checks: [
          {
            type: 'element_visible',
            name: 'Cross-origin check',
            pageUrl: 'https://other.example.com/cart',
            selector: '#btn',
          },
        ],
      });
    expect(crossOrigin.status).toBe(400);
    expect(crossOrigin.body.error.code).toBe('VALIDATION_ERROR');

    // >20 checks
    const tooManyChecks = Array.from({ length: 21 }, (_, idx) => ({
      type: 'element_visible',
      name: `Check ${idx + 1}`,
      pageUrl: 'https://example.com/',
      selector: `#el-${idx + 1}`,
    }));
    const overLimit = await request(app)
      .put(`/api/v1/projects/${projectId}/checks`)
      .send({ checks: tooManyChecks });
    expect(overLimit.status).toBe(400);
    expect(overLimit.body.error.code).toBe('VALIDATION_ERROR');

    // element_visible without selector
    const missingSelector = await request(app)
      .put(`/api/v1/projects/${projectId}/checks`)
      .send({
        checks: [
          {
            type: 'element_visible',
            name: 'Missing selector',
            pageUrl: 'https://example.com/',
          },
        ],
      });
    expect(missingSelector.status).toBe(400);
    expect(missingSelector.body.error.code).toBe('VALIDATION_ERROR');

    // element_visible with expectedText
    const unexpectedText = await request(app)
      .put(`/api/v1/projects/${projectId}/checks`)
      .send({
        checks: [
          {
            type: 'element_visible',
            name: 'Unexpected text',
            pageUrl: 'https://example.com/',
            selector: '#ok',
            expectedText: 'should not be here',
          },
        ],
      });
    expect(unexpectedText.status).toBe(400);
    expect(unexpectedText.body.error.code).toBe('VALIDATION_ERROR');

    // text_present without expectedText
    const missingExpectedText = await request(app)
      .put(`/api/v1/projects/${projectId}/checks`)
      .send({
        checks: [
          {
            type: 'text_present',
            name: 'Missing expected text',
            pageUrl: 'https://example.com/',
            selector: '#price',
          },
        ],
      });
    expect(missingExpectedText.status).toBe(400);
    expect(missingExpectedText.body.error.code).toBe('VALIDATION_ERROR');

    // Selector with null byte
    const nullByteSelector = await request(app)
      .put(`/api/v1/projects/${projectId}/checks`)
      .send({
        checks: [
          {
            type: 'element_visible',
            name: 'Bad selector',
            pageUrl: 'https://example.com/',
            selector: 'div\0span',
          },
        ],
      });
    expect(nullByteSelector.status).toBe(400);
    expect(nullByteSelector.body.error.code).toBe('VALIDATION_ERROR');
  });
});
