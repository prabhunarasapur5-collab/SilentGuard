import type { SqliteDatabase } from '../connection';
import type { DiagnosticReport, LikelyCause } from '../../types/api';

interface DiagnosticReportRow {
  scan_id: string;
  generated_at: string;
  provider: string;
  summary: string;
  key_findings_json: string;
  likely_causes_json: string;
  recommended_actions_json: string;
  limitations_json: string;
}

function safeParseArray<T>(raw: string): T[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export class DiagnosticRepository {
  constructor(private readonly db: SqliteDatabase) {}

  saveReport(
    report: DiagnosticReport,
    provider: 'gemini' | 'fallback' | 'custom',
  ): void {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO diagnostic_reports (
           scan_id, generated_at, provider, summary,
           key_findings_json, likely_causes_json, recommended_actions_json, limitations_json
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        report.scanId,
        report.generatedAt,
        provider,
        report.summary,
        JSON.stringify(report.keyFindings),
        JSON.stringify(report.likelyCauses),
        JSON.stringify(report.recommendedActions),
        JSON.stringify(report.limitations),
      );
  }

  findByScanId(scanId: string): DiagnosticReport | null {
    const row = this.db
      .prepare('SELECT * FROM diagnostic_reports WHERE scan_id = ?')
      .get(scanId) as DiagnosticReportRow | undefined;

    if (!row) {
      return null;
    }

    return {
      scanId: row.scan_id,
      generatedAt: row.generated_at,
      summary: row.summary,
      keyFindings: safeParseArray<string>(row.key_findings_json),
      likelyCauses: safeParseArray<LikelyCause>(row.likely_causes_json),
      recommendedActions: safeParseArray<string>(row.recommended_actions_json),
      limitations: safeParseArray<string>(row.limitations_json),
    };
  }
}
