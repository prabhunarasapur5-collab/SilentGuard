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

export class IssueRepository {
  constructor(private readonly db: SqliteDatabase) {}

  listByScanId(scanId: string): DetectedIssue[] {
    const issueRows = this.db
      .prepare(
        `SELECT id, fingerprint, title, description, category, severity, confidence,
                status, page_url, observed_at, suggested_investigation, diagnostic
         FROM issues
         WHERE scan_id = ?
         ORDER BY
           CASE severity
             WHEN 'critical' THEN 0
             WHEN 'high' THEN 1
             WHEN 'medium' THEN 2
             WHEN 'low' THEN 3
             ELSE 4
           END ASC,
           observed_at ASC`,
      )
      .all(scanId) as IssueRow[];

    if (issueRows.length === 0) {
      return [];
    }

    const evidenceRows = this.db
      .prepare(
        `SELECT e.issue_id, e.type, e.timestamp, e.message, e.url, e.http_status, e.details_json
         FROM evidence e
         INNER JOIN issues i ON i.id = e.issue_id
         WHERE i.scan_id = ?
         ORDER BY e.timestamp ASC`,
      )
      .all(scanId) as EvidenceRow[];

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

    return issueRows.map((row) => ({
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
    }));
  }
}
