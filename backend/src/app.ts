import express, { type Express } from 'express';
import type { EnvConfig } from './config/env';
import type { SqliteDatabase } from './db/connection';
import { CheckRepository } from './db/repositories/checkRepository';
import { DiagnosticRepository } from './db/repositories/diagnosticRepository';
import { IssueRepository } from './db/repositories/issueRepository';
import { ProjectRepository } from './db/repositories/projectRepository';
import { ScanRepository } from './db/repositories/scanRepository';
import { DiagnosticService } from './diagnostics/diagnosticService';
import { createGeminiDiagnosticGenerator } from './diagnostics/geminiDiagnostics';
import type { DiagnosticGeneratorFn } from './diagnostics/types';
import { createCorsMiddleware } from './middleware/cors';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { createRateLimitMiddleware } from './middleware/rateLimit';
import { requestIdMiddleware } from './middleware/requestId';
import { createHealthRouter } from './routes/health';
import { createProjectsRouter } from './routes/projects';
import { createScansRouter } from './routes/scans';
import { CheckService } from './services/checkService';
import { ComparisonService } from './services/comparisonService';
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
  diagnosticGenerator?: DiagnosticGeneratorFn;
}

export function createApp(deps: AppDependencies): Express {
  const app = express();
  const dnsLookup = deps.dnsLookup ?? defaultDnsLookup;
  const allowLoopbackForTest = deps.allowLoopbackForTest ?? false;

  const projectRepo = new ProjectRepository(deps.db);
  const checkRepo = new CheckRepository(deps.db);
  const scanRepo = new ScanRepository(deps.db);
  const issueRepo = new IssueRepository(deps.db);
  const diagnosticRepo = new DiagnosticRepository(deps.db);

  const diagnosticGenerator =
    deps.diagnosticGenerator ??
    createGeminiDiagnosticGenerator({
      apiKey: deps.env.geminiApiKey,
      model: deps.env.geminiModel,
    });
  const diagnosticService = new DiagnosticService(
    scanRepo,
    diagnosticRepo,
    diagnosticGenerator,
  );

  const scanWorker = new ScanWorker({
    env: deps.env,
    scanRepo,
    checkRepo,
    diagnosticService,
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
    issueRepo,
    scanWorker,
  );
  const comparisonService = new ComparisonService(
    scanRepo,
    issueRepo,
    checkRepo,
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
  app.use(
    '/api/v1',
    createScansRouter({
      scanService,
      comparisonService,
      diagnosticService,
    }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
