import { Router } from 'express';
import type { CheckService } from '../services/checkService';
import type { ProjectService } from '../services/projectService';
import type { ScanService } from '../services/scanService';

export interface ProjectsRouterDeps {
  projectService: ProjectService;
  checkService: CheckService;
  scanService: ScanService;
}

export function createProjectsRouter(deps: ProjectsRouterDeps): Router {
  const router = Router();

  router.post('/projects', async (req, res) => {
    const project = await deps.projectService.createProject(req.body);
    res.status(201).json({ project });
  });

  router.get('/projects', (req, res) => {
    const result = deps.projectService.listProjects(req.query);
    res.status(200).json(result);
  });

  router.get('/projects/:projectId', (req, res) => {
    const projectId = String(req.params.projectId);
    const project = deps.projectService.getProjectById(projectId);
    res.status(200).json({ project });
  });

  router.get('/projects/:projectId/checks', (req, res) => {
    const projectId = String(req.params.projectId);
    const items = deps.checkService.getChecksForProject(projectId);
    res.status(200).json({ items });
  });

  router.put('/projects/:projectId/checks', (req, res) => {
    const projectId = String(req.params.projectId);
    const items = deps.checkService.replaceChecksForProject(projectId, req.body);
    res.status(200).json({ items });
  });

  router.post('/projects/:projectId/scans', (req, res) => {
    const projectId = String(req.params.projectId);
    const scan = deps.scanService.startScan(projectId, req.body);
    res.status(202).json({ scan });
  });

  router.get('/projects/:projectId/scans', (req, res) => {
    const projectId = String(req.params.projectId);
    const result = deps.scanService.listProjectScans(projectId, req.query);
    res.status(200).json(result);
  });

  return router;
}
