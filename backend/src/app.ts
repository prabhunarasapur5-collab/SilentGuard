import express, { type Express } from 'express';
import type { EnvConfig } from './config/env';
import type { SqliteDatabase } from './db/connection';
import { CheckRepository } from './db/repositories/checkRepository';
import { ProjectRepository } from './db/repositories/projectRepository';
import { createCorsMiddleware } from './middleware/cors';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { createRateLimitMiddleware } from './middleware/rateLimit';
import { requestIdMiddleware } from './middleware/requestId';
import { createHealthRouter } from './routes/health';
import { createProjectsRouter } from './routes/projects';
import { CheckService } from './services/checkService';
import { ProjectService } from './services/projectService';
import { defaultDnsLookup, type DnsLookupFn } from './services/urlSecurity';

export interface AppDependencies {
  env: EnvConfig;
  db: SqliteDatabase;
  dnsLookup?: DnsLookupFn;
}

export function createApp(deps: AppDependencies): Express {
  const app = express();
  app.locals.db = deps.db;
  app.locals.env = deps.env;

  const projectRepo = new ProjectRepository(deps.db);
  const checkRepo = new CheckRepository(deps.db);
  const projectService = new ProjectService(
    projectRepo,
    deps.dnsLookup ?? defaultDnsLookup,
  );
  const checkService = new CheckService(projectRepo, checkRepo);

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
    }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
