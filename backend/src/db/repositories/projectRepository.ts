import type { SqliteDatabase } from '../connection';
import type { LatestScanSummary, Project } from '../../types/api';

interface ProjectRow {
  id: string;
  name: string;
  url: string;
  created_at: string;
  updated_at: string;
  checks_count: number;
  latest_scan_id: string | null;
  latest_scan_status: 'completed' | null;
  latest_scan_health_score: number | null;
  latest_scan_completed_at: string | null;
}

export interface CreateProjectRecord {
  id: string;
  name: string;
  url: string;
  createdAt: string;
  updatedAt: string;
}

function mapProjectRow(row: ProjectRow): Project {
  let latestScan: LatestScanSummary | null = null;
  if (
    row.latest_scan_id !== null &&
    row.latest_scan_status === 'completed' &&
    row.latest_scan_completed_at !== null
  ) {
    latestScan = {
      id: row.latest_scan_id,
      status: 'completed',
      healthScore: row.latest_scan_health_score ?? null,
      completedAt: row.latest_scan_completed_at,
    };
  }

  return {
    id: row.id,
    name: row.name,
    url: row.url,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    checksCount: Number(row.checks_count),
    latestScan,
  };
}

const BASE_PROJECT_SELECT = `
  SELECT
    p.id,
    p.name,
    p.url,
    p.created_at,
    p.updated_at,
    (SELECT COUNT(*) FROM checks c WHERE c.project_id = p.id) AS checks_count,
    s.id AS latest_scan_id,
    s.status AS latest_scan_status,
    s.health_score AS latest_scan_health_score,
    s.completed_at AS latest_scan_completed_at
  FROM projects p
  LEFT JOIN scans s
    ON s.id = (
      SELECT s2.id
      FROM scans s2
      WHERE s2.project_id = p.id AND s2.status = 'completed'
      ORDER BY s2.completed_at DESC, s2.started_at DESC
      LIMIT 1
    )
`;

export class ProjectRepository {
  constructor(private readonly db: SqliteDatabase) {}

  create(record: CreateProjectRecord): Project {
    this.db
      .prepare(
        `INSERT INTO projects (id, name, url, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(
        record.id,
        record.name,
        record.url,
        record.createdAt,
        record.updatedAt,
      );

    return {
      id: record.id,
      name: record.name,
      url: record.url,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      checksCount: 0,
      latestScan: null,
    };
  }

  findById(projectId: string): Project | null {
    const row = this.db
      .prepare(`${BASE_PROJECT_SELECT} WHERE p.id = ?`)
      .get(projectId) as ProjectRow | undefined;

    return row ? mapProjectRow(row) : null;
  }

  list(limit: number, offset: number): { items: Project[]; total: number } {
    const countRow = this.db
      .prepare('SELECT COUNT(*) AS total FROM projects')
      .get() as { total: number };

    const rows = this.db
      .prepare(
        `${BASE_PROJECT_SELECT}
         ORDER BY p.created_at DESC, p.id ASC
         LIMIT ? OFFSET ?`,
      )
      .all(limit, offset) as ProjectRow[];

    return {
      items: rows.map(mapProjectRow),
      total: Number(countRow.total),
    };
  }
}
