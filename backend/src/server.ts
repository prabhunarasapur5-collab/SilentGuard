import { createApp } from './app';
import { loadEnv } from './config/env';
import { openDatabase } from './db/connection';
import { runMigrations } from './db/migrations';

function startServer(): void {
  const env = loadEnv();
  const db = openDatabase(env.databasePath);
  runMigrations(db);

  const app = createApp({ env, db });

  const server = app.listen(env.port, env.host, () => {
    console.log(
      `SilentGuard API listening on http://${env.host}:${env.port} (${env.nodeEnv})`,
    );
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down SilentGuard API...`);
    server.close((closeErr) => {
      if (closeErr) {
        console.error('Error closing HTTP server:', closeErr);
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
