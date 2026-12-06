import type { SqliteDatabase } from '../connection';
import type {
  Confidence,
  DetectedIssue,
  IssueCategory,
  IssueEvidence,
  IssueStatus,
  Severity,
} from '../../types/api';

interface IssueRow {
  id: string;
  fingerprint: string;
  title: string;
  description: string;
  category: IssueCategory;
  severity: Severity;
  confidence: Confidence;
  status: IssueStatus;
  page_url: string;
  observed_at: string;
  suggested_investigation: string;
  diagnostic: string | null;
}

interface EvidenceRow {
  issue_id: string;
  type: string;
  timestamp: string;
  message: string;
  url: string | null;
  http_status: number | null;
  details_json: string | null;
}

export interface ListIssuesFilter {
  severity?: Severity;
  status?: IssueStatus;
  limit?: number;
  offset?: number;
}

export class IssueRepository {
  constructor(private readonly db: SqliteDatabase) {}

  listByScanId(scanId: string): DetectedIssue[] {
    return this.listFilteredByScanId(scanId, { limit: 1000, offset: 0 }).items;
  }

  listFilteredByScanId(
    scanId: string,
    filter: ListIssuesFilter,
  ): { items: DetectedIssue[]; total: number } {
    const conditions: string[] = ['scan_id = ?'];
    const params: Array<string | number> = [scanId];

    if (filter.severity) {
      conditions.push('severity = ?');
      params.push(filter.severity);
    }
    if (filter.status) {
      conditions.push('status = ?');
      params.push(filter.status);
    }

    const whereClause = conditions.join(' AND ');
    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS total FROM issues WHERE ${whereClause}`)
      .get(...params) as { total: number };

    const limit = filter.limit ?? 50;
    const offset = filter.offset ?? 0;

    const issueRows = this.db
      .prepare(
        `SELECT id, fingerprint, title, description, category, severity, confidence,
                status, page_url, observed_at, suggested_investigation, diagnostic
         FROM issues
         WHERE ${whereClause}
         ORDER BY
           CASE severity
             WHEN 'critical' THEN 0
             WHEN 'high' THEN 1
             WHEN 'medium' THEN 2
             WHEN 'low' THEN 3
             ELSE 4
           END ASC,
           observed_at ASC,
           id ASC
         LIMIT ? OFFSET ?`,
      )
      .all(...params, limit, offset) as IssueRow[];

    if (issueRows.length === 0) {
      return { items: [], total: Number(countRow.total) };
    }

    const placeholders = issueRows.map(() => '?').join(', ');
    const issueIds = issueRows.map((r) => r.id);

    const evidenceRows = this.db
      .prepare(
        `SELECT issue_id, type, timestamp, message, url, http_status, details_json
         FROM evidence
         WHERE issue_id IN (${placeholders})
         ORDER BY timestamp ASC`,
      )
      .all(...issueIds) as EvidenceRow[];

    const evidenceByIssue = new Map<string, IssueEvidence[]>();
    for (const row of evidenceRows) {
      let extra: Record<string, unknown> = {};
      if (row.details_json) {
        try {
          extra = JSON.parse(row.details_json) as Record<string, unknown>;
        } catch {
          extra = {};
        }
      }

      const item: IssueEvidence = {
        ...extra,
        type: row.type,
        timestamp: row.timestamp,
        message: row.message,
      };
      if (row.url !== null) {
        item.url = row.url;
      }
      if (row.http_status !== null) {
        item.httpStatus = row.http_status;
      }

      const list = evidenceByIssue.get(row.issue_id) ?? [];
      list.push(item);
      evidenceByIssue.set(row.issue_id, list);
    }

    return {
      items: issueRows.map((row) => ({
        id: row.id,
        fingerprint: row.fingerprint,
        title: row.title,
        description: row.description,
        category: row.category,
        severity: row.severity,
        confidence: row.confidence,
        status: row.status,
        pageUrl: row.page_url,
        evidence: evidenceByIssue.get(row.id) ?? [],
        observedAt: row.observed_at,
        suggestedInvestigation: row.suggested_investigation,
        diagnostic: row.diagnostic,
      })),
      total: Number(countRow.total),
    };
  }
}
