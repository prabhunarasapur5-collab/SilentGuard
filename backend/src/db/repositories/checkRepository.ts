import type { SqliteDatabase } from '../connection';
import type { CheckType, ProjectCheck, Severity } from '../../types/api';

interface CheckRow {
  id: string;
  type: CheckType;
  name: string;
  page_url: string;
  selector: string | null;
  expected_text: string | null;
  severity: Severity;
  enabled: number;
}

function mapCheckRow(row: CheckRow): ProjectCheck {
  const check: ProjectCheck = {
    id: row.id,
    type: row.type,
    name: row.name,
    pageUrl: row.page_url,
    severity: row.severity,
    enabled: row.enabled === 1,
  };

  if (row.selector !== null) {
    check.selector = row.selector;
  }
  if (row.expected_text !== null) {
    check.expectedText = row.expected_text;
  }

  return check;
}

export class CheckRepository {
  constructor(private readonly db: SqliteDatabase) {}

  listByProjectId(projectId: string): ProjectCheck[] {
    const rows = this.db
      .prepare(
        `SELECT id, type, name, page_url, selector, expected_text, severity, enabled
         FROM checks
         WHERE project_id = ?
         ORDER BY position ASC`,
      )
      .all(projectId) as CheckRow[];

    return rows.map(mapCheckRow);
  }

  replaceForProject(
    projectId: string,
    checks: ProjectCheck[],
    updatedAt: string,
  ): ProjectCheck[] {
    const deleteStmt = this.db.prepare(
      'DELETE FROM checks WHERE project_id = ?',
    );
    const insertStmt = this.db.prepare(
      `INSERT INTO checks (
         id, project_id, type, name, page_url, selector, expected_text, severity, enabled, position, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const updateProjectStmt = this.db.prepare(
      'UPDATE projects SET updated_at = ? WHERE id = ?',
    );

    const tx = this.db.transaction(() => {
      deleteStmt.run(projectId);

      checks.forEach((check, index) => {
        insertStmt.run(
          check.id,
          projectId,
          check.type,
          check.name,
          check.pageUrl,
          check.selector ?? null,
          check.expectedText ?? null,
          check.severity,
          check.enabled ? 1 : 0,
          index,
          updatedAt,
          updatedAt,
        );
      });

      updateProjectStmt.run(updatedAt, projectId);
    });

    tx();
    return checks;
  }
}
