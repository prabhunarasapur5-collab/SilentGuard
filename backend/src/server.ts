import { createApp } from './app';
import { loadEnv } from './config/env';
import { openDatabase } from './db/connection';
import { runMigrations } from './db/migrations';
import { ScanRepository } from './db/repositories/scanRepository';
import type { ScanWorker } from './workers/scanWorker';

function startServer(): void {
  const env = loadEnv();
  const db = openDatabase(env.databasePath);
  runMigrations(db);

  // Mark any scans left queued/running from an unexpected prior process exit as cancelled.
  new ScanRepository(db).cancelActiveScans(
    'Scan cancelled due to server restart.',
  );

  const app = createApp({ env, db });
  const scanWorker = app.locals.scanWorker as ScanWorker;

  const server = app.listen(env.port, env.host, () => {
    console.log(
      `SilentGuard API listening on http://${env.host}:${env.port} (${env.nodeEnv})`,
    );
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down SilentGuard API...`);
    server.close(async (closeErr) => {
      if (closeErr) {
        console.error('Error closing HTTP server:', closeErr);
      }
      try {
        await scanWorker.shutdown();
      } catch (workerErr) {
        console.error('Error shutting down scan worker:', workerErr);
      }
      try {
        db.close();
      } catch (dbErr) {
        console.error('Error closing SQLite database:', dbErr);
      }
      process.exit(closeErr ? 1 : 0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer();
