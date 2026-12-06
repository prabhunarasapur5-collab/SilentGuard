import type { SqliteDatabase } from './connection';

interface Migration {
  version: number;
  name: string;
  sql: string;
}

const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial_schema',
    sql: `
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        url TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );

      CREATE TABLE IF NOT EXISTS checks (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('text_present', 'element_visible')),
        name TEXT NOT NULL,
        page_url TEXT NOT NULL,
        selector TEXT,
        expected_text TEXT,
        severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low', 'info')),
        enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
        position INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS scans (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        target_url TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'completed', 'failed', 'cancelled')),
        scan_kind TEXT NOT NULL CHECK (scan_kind IN ('baseline', 'follow_up')),
        started_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        completed_at TEXT,
        progress_stage TEXT NOT NULL CHECK (
          progress_stage IN (
            'queued',
            'launching_browser',
            'checking_pages',
            'checking_requests',
            'checking_links',
            'measuring_performance',
            'analysing_results',
            'generating_diagnostics',
            'completed',
            'failed'
          )
        ),
        progress_percent INTEGER NOT NULL DEFAULT 0 CHECK (progress_percent >= 0 AND progress_percent <= 100),
        progress_message TEXT NOT NULL,
        options_json TEXT,
        health_score INTEGER,
        critical_count INTEGER NOT NULL DEFAULT 0,
        high_count INTEGER NOT NULL DEFAULT 0,
        medium_count INTEGER NOT NULL DEFAULT 0,
        low_count INTEGER NOT NULL DEFAULT 0,
        info_count INTEGER NOT NULL DEFAULT 0,
        pages_checked INTEGER NOT NULL DEFAULT 0,
        requests_checked INTEGER NOT NULL DEFAULT 0,
        duration_ms INTEGER NOT NULL DEFAULT 0,
        root_load_time_ms REAL,
        error_json TEXT,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS scan_pages (
        id TEXT PRIMARY KEY,
        scan_id TEXT NOT NULL,
        url TEXT NOT NULL,
        normalized_url TEXT NOT NULL,
        depth INTEGER NOT NULL DEFAULT 0,
        http_status INTEGER,
        load_success INTEGER NOT NULL CHECK (load_success IN (0, 1)),
        load_time_ms REAL,
        error_message TEXT,
        checked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        FOREIGN KEY (scan_id) REFERENCES scans(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS scan_check_results (
        id TEXT PRIMARY KEY,
        scan_id TEXT NOT NULL,
        check_id TEXT NOT NULL,
        page_url TEXT NOT NULL,
        normalized_page_url TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('passed', 'failed', 'not_evaluated', 'config_error')),
        observed_value TEXT,
        reason TEXT,
        evaluated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        FOREIGN KEY (scan_id) REFERENCES scans(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS issues (
        id TEXT PRIMARY KEY,
        scan_id TEXT NOT NULL,
        rule_id TEXT NOT NULL,
        fingerprint TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        category TEXT NOT NULL CHECK (
          category IN (
            'availability',
            'navigation',
            'broken_link',
            'browser_error',
            'api_failure',
            'performance',
            'assertion_failure',
            'security_notice'
          )
        ),
        severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low', 'info')),
        confidence TEXT NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
        status TEXT NOT NULL CHECK (status IN ('new', 'persistent', 'resolved')),
        page_url TEXT NOT NULL,
        observed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        suggested_investigation TEXT NOT NULL,
        diagnostic TEXT,
        FOREIGN KEY (scan_id) REFERENCES scans(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS evidence (
        id TEXT PRIMARY KEY,
        issue_id TEXT NOT NULL,
        type TEXT NOT NULL,
        timestamp TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        message TEXT NOT NULL,
        url TEXT,
        http_status INTEGER,
        details_json TEXT,
        FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS diagnostic_reports (
        scan_id TEXT PRIMARY KEY,
        generated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        provider TEXT NOT NULL,
        summary TEXT NOT NULL,
        key_findings_json TEXT NOT NULL,
        likely_causes_json TEXT NOT NULL,
        recommended_actions_json TEXT NOT NULL,
        limitations_json TEXT NOT NULL,
        FOREIGN KEY (scan_id) REFERENCES scans(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_projects_created_at ON projects(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_checks_project_id ON checks(project_id, position ASC);
      CREATE INDEX IF NOT EXISTS idx_scans_project_started_at ON scans(project_id, started_at DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_scans_one_active_per_project
        ON scans(project_id)
        WHERE status IN ('queued', 'running');
      CREATE INDEX IF NOT EXISTS idx_scan_pages_scan_id ON scan_pages(scan_id);
      CREATE INDEX IF NOT EXISTS idx_scan_check_results_scan_id ON scan_check_results(scan_id);
      CREATE INDEX IF NOT EXISTS idx_issues_scan_id ON issues(scan_id);
      CREATE INDEX IF NOT EXISTS idx_issues_fingerprint ON issues(fingerprint);
      CREATE INDEX IF NOT EXISTS idx_issues_scan_severity_status ON issues(scan_id, severity, status);
      CREATE INDEX IF NOT EXISTS idx_evidence_issue_id ON evidence(issue_id);
    `,
  },
  {
    version: 2,
    name: 'add_scan_metadata_columns',
    sql: `
      ALTER TABLE scans ADD COLUMN unreachable_urls_json TEXT NOT NULL DEFAULT '[]';
      ALTER TABLE scans ADD COLUMN not_evaluated_check_ids_json TEXT NOT NULL DEFAULT '[]';
    `,
  },
];

/**
 * Applies pending SQLite schema migrations idempotently inside transactions.
 */
export function runMigrations(db: SqliteDatabase): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );
  `);

  const appliedRows = db
    .prepare('SELECT version FROM schema_migrations')
    .all() as Array<{ version: number }>;
  const appliedVersions = new Set(appliedRows.map((row) => row.version));

  const insertMigration = db.prepare(
    'INSERT INTO schema_migrations (version, name) VALUES (?, ?)',
  );

  for (const migration of MIGRATIONS) {
    if (appliedVersions.has(migration.version)) {
      continue;
    }

    const apply = db.transaction(() => {
      db.exec(migration.sql);
      insertMigration.run(migration.version, migration.name);
    });

    apply();
  }
}
