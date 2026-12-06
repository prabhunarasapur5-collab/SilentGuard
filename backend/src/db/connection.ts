import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

export type SqliteDatabase = Database.Database;

/**
 * Opens a SQLite database connection with foreign keys and safe concurrency pragmas enabled.
 * Creates the parent directory automatically for file-backed databases.
 */
export function openDatabase(databasePath: string): SqliteDatabase {
  const isMemory = databasePath === ':memory:';
  const resolvedPath = isMemory ? databasePath : path.resolve(databasePath);

  if (!isMemory) {
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  }

  const db = new Database(resolvedPath);
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');

  if (!isMemory) {
    db.pragma('journal_mode = WAL');
  }

  return db;
}
