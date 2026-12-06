import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openDatabase, type SqliteDatabase } from '../src/db/connection';
import { runMigrations } from '../src/db/migrations';

const tempDirs: string[] = [];
const openDbs: SqliteDatabase[] = [];

afterEach(() => {
  while (openDbs.length > 0) {
    const db = openDbs.pop();
    db?.close();
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('SQLite connection and migrations', () => {
  it('initializes all required tables, indexes, and foreign keys idempotently', () => {
    const db = openDatabase(':memory:');
    openDbs.push(db);

    runMigrations(db);
    // Calling runMigrations a second time must be a safe no-op.
    runMigrations(db);

    const fkPragma = db.pragma('foreign_keys', { simple: true });
    expect(fkPragma).toBe(1);

    const tables = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name ASC",
      )
      .all() as Array<{ name: string }>;

    const tableNames = tables.map((t) => t.name);
    expect(tableNames).toEqual(
      expect.arrayContaining([
        'schema_migrations',
        'projects',
        'checks',
        'scans',
        'scan_pages',
        'scan_check_results',
        'issues',
        'evidence',
        'diagnostic_reports',
      ]),
    );

    const migrations = db
      .prepare('SELECT version, name FROM schema_migrations ORDER BY version ASC')
      .all() as Array<{ version: number; name: string }>;
    expect(migrations).toEqual([
      { version: 1, name: 'initial_schema' },
      { version: 2, name: 'add_scan_metadata_columns' },
    ]);
  });

  it('creates parent directories for file-backed databases and enforces constraints', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'silentguard-db-'));
    tempDirs.push(tempDir);

    const dbPath = path.join(tempDir, 'nested', 'silentguard.db');
    const db = openDatabase(dbPath);
    openDbs.push(db);
    runMigrations(db);

    expect(fs.existsSync(dbPath)).toBe(true);

    // Insert a project and verify default ISO 8601 UTC timestamps.
    db.prepare('INSERT INTO projects (id, name, url) VALUES (?, ?, ?)').run(
      'prj_test1',
      'Example',
      'https://example.com',
    );

    const project = db
      .prepare('SELECT created_at, updated_at FROM projects WHERE id = ?')
      .get('prj_test1') as { created_at: string; updated_at: string };

    expect(project.created_at).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
    );

    // Foreign key check: inserting a check for a missing project must fail.
    expect(() =>
      db
        .prepare(
          'INSERT INTO checks (id, project_id, type, name, page_url, severity) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .run(
          'chk_bad',
          'prj_missing',
          'text_present',
          'Missing project',
          'https://example.com',
          'medium',
        ),
    ).toThrow();

    // Unique active scan per project check.
    db.prepare(
      `INSERT INTO scans (id, project_id, target_url, status, scan_kind, progress_stage, progress_percent, progress_message)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      'scn_1',
      'prj_test1',
      'https://example.com',
      'queued',
      'baseline',
      'queued',
      0,
      'Scan queued',
    );

    expect(() =>
      db
        .prepare(
          `INSERT INTO scans (id, project_id, target_url, status, scan_kind, progress_stage, progress_percent, progress_message)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          'scn_2',
          'prj_test1',
          'https://example.com',
          'running',
          'follow_up',
          'launching_browser',
          10,
          'Running',
        ),
    ).toThrow();
  });
});
