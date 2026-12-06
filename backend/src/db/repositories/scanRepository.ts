import { randomUUID } from 'node:crypto';
import type { SqliteDatabase } from '../connection';
import type {
  CheckEvaluationObservation,
  PageObservation,
} from '../../detection/rules';
import type { NormalizedScanOptions } from '../../schemas/scan.schema';
import type {
  DetectedIssue,
  ProgressStage,
  Scan,
  ScanError,
  ScanKind,
  ScanStatus,
  Severity,
} from '../../types/api';
import { AppError } from '../../middleware/errorHandler';

interface ScanRow {
  id: string;
  project_id: string;
  target_url: string;
  status: ScanStatus;
  scan_kind: ScanKind;
  started_at: string;
  completed_at: string | null;
  progress_stage: ProgressStage;
  progress_percent: number;
  progress_message: string;
  options_json: string | null;
  health_score: number | null;
  critical_count: number;
  high_count: number;
  medium_count: number;
  low_count: number;
  info_count: number;
  pages_checked: number;
  requests_checked: number;
  duration_ms: number;
  root_load_time_ms: number | null;
  unreachable_urls_json: string;
  not_evaluated_check_ids_json: string;
  error_json: string | null;
}

export interface ScanMetadata {
  loadTimeMs: number | null;
  unreachableUrls: string[];
  notEvaluatedCheckIds: string[];
}

export interface CreateQueuedScanRecord {
  id: string;
  projectId: string;
  targetUrl: string;
  startedAt: string;
  options: NormalizedScanOptions;
}

export interface CompleteScanInput {
  scanId: string;
  projectId: string;
  completedAt: string;
  severityCounts: Record<Severity, number>;
  pagesChecked: number;
  requestsChecked: number;
  durationMs: number;
  rootLoadTimeMs: number | null;
  unreachableUrls: string[];
  notEvaluatedCheckIds: string[];
  pages: PageObservation[];
  checkResults: CheckEvaluationObservation[];
  issues: Array<DetectedIssue & { ruleId: string }>;
}

function safeParseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) {
    return fallback;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mapScanRow(row: ScanRow): Scan {
  const error = safeParseJson<ScanError | null>(row.error_json, null);

  return {
    id: row.id,
    projectId: row.project_id,
    targetUrl: row.target_url,
    status: row.status,
    scanKind: row.scan_kind,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    progress: {
      stage: row.progress_stage,
      percent: Number(row.progress_percent),
      message: row.progress_message,
    },
    summary:
      row.status === 'completed'
        ? {
            healthScore: row.health_score ?? null,
            critical: Number(row.critical_count),
            high: Number(row.high_count),
            medium: Number(row.medium_count),
            low: Number(row.low_count),
            info: Number(row.info_count),
            pagesChecked: Number(row.pages_checked),
            requestsChecked: Number(row.requests_checked),
            durationMs: Number(row.duration_ms),
          }
        : null,
    error,
  };
}

export class ScanRepository {
  constructor(private readonly db: SqliteDatabase) {}

  createQueuedScan(record: CreateQueuedScanRecord): Scan {
    try {
      this.db
        .prepare(
          `INSERT INTO scans (
             id, project_id, target_url, status, scan_kind, started_at, completed_at,
             progress_stage, progress_percent, progress_message, options_json, health_score, error_json
           ) VALUES (?, ?, ?, 'queued', 'follow_up', ?, NULL, 'queued', 0, 'Scan queued', ?, NULL, NULL)`,
        )
        .run(
          record.id,
          record.projectId,
          record.targetUrl,
          record.startedAt,
          JSON.stringify(record.options),
        );
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'SQLITE_CONSTRAINT_UNIQUE') {
        throw new AppError(
          409,
          'SCAN_ALREADY_ACTIVE',
          'A scan is already queued or running for this project.',
        );
      }
      throw err;
    }

    return this.findById(record.id)!;
  }

  findById(scanId: string): Scan | null {
    const row = this.db
      .prepare('SELECT * FROM scans WHERE id = ?')
      .get(scanId) as ScanRow | undefined;
    return row ? mapScanRow(row) : null;
  }

  listByProjectId(
    projectId: string,
    limit: number,
    offset: number,
  ): { items: Scan[]; total: number } {
    const countRow = this.db
      .prepare('SELECT COUNT(*) AS total FROM scans WHERE project_id = ?')
      .get(projectId) as { total: number };

    const rows = this.db
      .prepare(
        `SELECT * FROM scans
         WHERE project_id = ?
         ORDER BY started_at DESC, rowid DESC
         LIMIT ? OFFSET ?`,
      )
      .all(projectId, limit, offset) as ScanRow[];

    return {
      items: rows.map(mapScanRow),
      total: Number(countRow.total),
    };
  }

  listCheckResultsByScanId(
    scanId: string,
  ): Array<{
    checkId: string;
    pageUrl: string;
    normalizedPageUrl: string;
    status: string;
  }> {
    const rows = this.db
      .prepare(
        `SELECT check_id, page_url, normalized_page_url, status
         FROM scan_check_results
         WHERE scan_id = ?`,
      )
      .all(scanId) as Array<{
      check_id: string;
      page_url: string;
      normalized_page_url: string;
      status: string;
    }>;

    return rows.map((row) => ({
      checkId: row.check_id,
      pageUrl: row.page_url,
      normalizedPageUrl: row.normalized_page_url,
      status: row.status,
    }));
  }

  listFailedPageUrlsByScanId(scanId: string): string[] {
    const rows = this.db
      .prepare(
        `SELECT normalized_url FROM scan_pages
         WHERE scan_id = ? AND load_success = 0`,
      )
      .all(scanId) as Array<{ normalized_url: string }>;
    return rows.map((r) => r.normalized_url);
  }

  findOptionsById(scanId: string): NormalizedScanOptions | null {
    const row = this.db
      .prepare('SELECT options_json FROM scans WHERE id = ?')
      .get(scanId) as { options_json: string | null } | undefined;
    if (!row) {
      return null;
    }
    return safeParseJson<NormalizedScanOptions | null>(row.options_json, null);
  }

  findMetadataById(scanId: string): ScanMetadata | null {
    const row = this.db
      .prepare(
        `SELECT root_load_time_ms, unreachable_urls_json, not_evaluated_check_ids_json
         FROM scans WHERE id = ?`,
      )
      .get(scanId) as
      | {
          root_load_time_ms: number | null;
          unreachable_urls_json: string;
          not_evaluated_check_ids_json: string;
        }
      | undefined;

    if (!row) {
      return null;
    }

    return {
      loadTimeMs: row.root_load_time_ms ?? null,
      unreachableUrls: safeParseJson<string[]>(row.unreachable_urls_json, []),
      notEvaluatedCheckIds: safeParseJson<string[]>(
        row.not_evaluated_check_ids_json,
        [],
      ),
    };
  }

  hasActiveScan(projectId: string): boolean {
    const row = this.db
      .prepare(
        `SELECT 1 AS found FROM scans
         WHERE project_id = ? AND status IN ('queued', 'running')
         LIMIT 1`,
      )
      .get(projectId) as { found: number } | undefined;
    return row !== undefined;
  }

  hasCompletedScan(projectId: string, excludeScanId?: string): boolean {
    const row = excludeScanId
      ? (this.db
          .prepare(
            `SELECT 1 AS found FROM scans
             WHERE project_id = ? AND status = 'completed' AND id != ?
             LIMIT 1`,
          )
          .get(projectId, excludeScanId) as { found: number } | undefined)
      : (this.db
          .prepare(
            `SELECT 1 AS found FROM scans
             WHERE project_id = ? AND status = 'completed'
             LIMIT 1`,
          )
          .get(projectId) as { found: number } | undefined);

    return row !== undefined;
  }

  updateProgress(
    scanId: string,
    stage: ProgressStage,
    percent: number,
    message: string,
    markRunning = false,
  ): void {
    if (markRunning) {
      this.db
        .prepare(
          `UPDATE scans
           SET status = 'running',
               progress_stage = ?,
               progress_percent = ?,
               progress_message = ?
           WHERE id = ? AND status IN ('queued', 'running')`,
        )
        .run(stage, percent, message, scanId);
      return;
    }

    this.db
      .prepare(
        `UPDATE scans
         SET progress_stage = ?,
             progress_percent = ?,
             progress_message = ?
         WHERE id = ? AND status IN ('queued', 'running')`,
      )
      .run(stage, percent, message, scanId);
  }

  completeScan(input: CompleteScanInput): ScanKind {
    const updateScanStmt = this.db.prepare(
      `UPDATE scans
       SET status = 'completed',
           scan_kind = ?,
           completed_at = ?,
           progress_stage = 'completed',
           progress_percent = 100,
           progress_message = 'Scan completed',
           health_score = NULL,
           critical_count = ?,
           high_count = ?,
           medium_count = ?,
           low_count = ?,
           info_count = ?,
           pages_checked = ?,
           requests_checked = ?,
           duration_ms = ?,
           root_load_time_ms = ?,
           unreachable_urls_json = ?,
           not_evaluated_check_ids_json = ?,
           error_json = NULL
       WHERE id = ?`,
    );

    const insertPageStmt = this.db.prepare(
      `INSERT INTO scan_pages (
         id, scan_id, url, normalized_url, depth, http_status, load_success, load_time_ms, error_message, checked_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    const insertCheckResultStmt = this.db.prepare(
      `INSERT INTO scan_check_results (
         id, scan_id, check_id, page_url, normalized_page_url, status, observed_value, reason, evaluated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    const insertIssueStmt = this.db.prepare(
      `INSERT INTO issues (
         id, scan_id, rule_id, fingerprint, title, description, category, severity, confidence,
         status, page_url, observed_at, suggested_investigation, diagnostic
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    const insertEvidenceStmt = this.db.prepare(
      `INSERT INTO evidence (
         id, issue_id, type, timestamp, message, url, http_status, details_json
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    let resolvedKind: ScanKind = 'follow_up';

    const tx = this.db.transaction(() => {
      const priorBaseline = this.db
        .prepare(
          `SELECT id FROM scans
           WHERE project_id = ? AND status = 'completed' AND scan_kind = 'baseline' AND id != ?
           ORDER BY completed_at ASC, rowid ASC
           LIMIT 1`,
        )
        .get(input.projectId, input.scanId) as { id: string } | undefined;

      const priorAnyCompleted = priorBaseline
        ? true
        : this.hasCompletedScan(input.projectId, input.scanId);
      resolvedKind = priorAnyCompleted ? 'follow_up' : 'baseline';

      const baselineFingerprints = new Set<string>();
      if (priorBaseline) {
        const fpRows = this.db
          .prepare('SELECT fingerprint FROM issues WHERE scan_id = ?')
          .all(priorBaseline.id) as Array<{ fingerprint: string }>;
        for (const r of fpRows) {
          baselineFingerprints.add(r.fingerprint);
        }
      }

      updateScanStmt.run(
        resolvedKind,
        input.completedAt,
        input.severityCounts.critical,
        input.severityCounts.high,
        input.severityCounts.medium,
        input.severityCounts.low,
        input.severityCounts.info,
        input.pagesChecked,
        input.requestsChecked,
        input.durationMs,
        input.rootLoadTimeMs,
        JSON.stringify(input.unreachableUrls),
        JSON.stringify(input.notEvaluatedCheckIds),
        input.scanId,
      );

      for (const page of input.pages) {
        insertPageStmt.run(
          `spg_${randomUUID()}`,
          input.scanId,
          page.url,
          page.normalizedUrl,
          page.isRoot ? 0 : 1,
          page.httpStatus,
          page.loadSuccess ? 1 : 0,
          page.loadTimeMs,
          page.errorMessage ?? null,
          page.checkedAt,
        );
      }

      for (const chk of input.checkResults) {
        insertCheckResultStmt.run(
          `scr_${randomUUID()}`,
          input.scanId,
          chk.checkId,
          chk.pageUrl,
          chk.pageUrl,
          chk.status,
          chk.observedValue ?? null,
          chk.reason ?? null,
          chk.evaluatedAt,
        );
      }

      for (const issue of input.issues) {
        const effectiveStatus =
          resolvedKind === 'follow_up' &&
          baselineFingerprints.has(issue.fingerprint)
            ? 'persistent'
            : issue.status;

        insertIssueStmt.run(
          issue.id,
          input.scanId,
          issue.ruleId,
          issue.fingerprint,
          issue.title,
          issue.description,
          issue.category,
          issue.severity,
          issue.confidence,
          effectiveStatus,
          issue.pageUrl,
          issue.observedAt,
          issue.suggestedInvestigation,
          issue.diagnostic,
        );

        for (const ev of issue.evidence) {
          const { type, timestamp, message, url, httpStatus, ...extra } = ev;
          const detailsJson =
            Object.keys(extra).length > 0 ? JSON.stringify(extra) : null;

          insertEvidenceStmt.run(
            `evd_${randomUUID()}`,
            issue.id,
            type,
            timestamp,
            message,
            url ?? null,
            httpStatus ?? null,
            detailsJson,
          );
        }
      }
    });

    tx();
    return resolvedKind;
  }

  failScan(
    scanId: string,
    code: string,
    message: string,
    completedAt: string,
  ): void {
    this.db
      .prepare(
        `UPDATE scans
         SET status = 'failed',
             completed_at = ?,
             progress_stage = 'failed',
             progress_percent = 100,
             progress_message = ?,
             error_json = ?
         WHERE id = ? AND status IN ('queued', 'running')`,
      )
      .run(completedAt, message, JSON.stringify({ code, message }), scanId);
  }

  cancelActiveScans(reasonMessage: string): number {
    const result = this.db
      .prepare(
        `UPDATE scans
         SET status = 'cancelled',
             completed_at = ?,
             progress_stage = 'failed',
             progress_percent = 100,
             progress_message = ?,
             error_json = ?
         WHERE status IN ('queued', 'running')`,
      )
      .run(
        new Date().toISOString(),
        reasonMessage,
        JSON.stringify({ code: 'SCAN_CANCELLED', message: reasonMessage }),
      );
    return result.changes;
  }
}
