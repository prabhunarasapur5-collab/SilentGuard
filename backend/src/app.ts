import express, { type Express } from 'express';
import type { EnvConfig } from './config/env';
import type { SqliteDatabase } from './db/connection';
import { CheckRepository } from './db/repositories/checkRepository';
import { ProjectRepository } from './db/repositories/projectRepository';
import { ScanRepository } from './db/repositories/scanRepository';
import { createCorsMiddleware } from './middleware/cors';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { createRateLimitMiddleware } from './middleware/rateLimit';
import { requestIdMiddleware } from './middleware/requestId';
import { createHealthRouter } from './routes/health';
import { createProjectsRouter } from './routes/projects';
import { createScansRouter } from './routes/scans';
import { CheckService } from './services/checkService';
import { ProjectService } from './services/projectService';
import { ScanService } from './services/scanService';
import { defaultDnsLookup, type DnsLookupFn } from './services/urlSecurity';
import { ScanWorker, type ScanExecutorFn } from './workers/scanWorker';

export interface AppDependencies {
  env: EnvConfig;
  db: SqliteDatabase;
  dnsLookup?: DnsLookupFn;
  allowLoopbackForTest?: boolean;
  scanExecutor?: ScanExecutorFn;
}

export function createApp(deps: AppDependencies): Express {
  const app = express();
  const dnsLookup = deps.dnsLookup ?? defaultDnsLookup;
  const allowLoopbackForTest = deps.allowLoopbackForTest ?? false;

  const projectRepo = new ProjectRepository(deps.db);
  const checkRepo = new CheckRepository(deps.db);
  const scanRepo = new ScanRepository(deps.db);

  const scanWorker = new ScanWorker({
    env: deps.env,
    scanRepo,
    checkRepo,
    dnsLookup,
    allowLoopbackForTest,
    scanExecutor: deps.scanExecutor,
  });

  const projectService = new ProjectService(
    projectRepo,
    dnsLookup,
    allowLoopbackForTest,
  );
  const checkService = new CheckService(projectRepo, checkRepo);
  const scanService = new ScanService(
    deps.env,
    projectRepo,
    scanRepo,
    scanWorker,
  );

  app.locals.db = deps.db;
  app.locals.env = deps.env;
  app.locals.scanWorker = scanWorker;

  app.disable('x-powered-by');
  app.use(requestIdMiddleware);
  app.use(createCorsMiddleware(deps.env.corsOrigins));
  app.use(createRateLimitMiddleware(deps.env));
  app.use(express.json({ limit: deps.env.jsonBodyLimit }));

  app.use(createHealthRouter());
  app.use(
    '/api/v1',
    createProjectsRouter({
      projectService,
      checkService,
      scanService,
    }),
  );
  app.use('/api/v1', createScansRouter({ scanService }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
