import { Router } from 'express';
import type { ScanService } from '../services/scanService';

export interface ScansRouterDeps {
  scanService: ScanService;
}

export function createScansRouter(deps: ScansRouterDeps): Router {
  const router = Router();

  router.get('/scans/:scanId', (req, res) => {
    const scanId = String(req.params.scanId);
    const scan = deps.scanService.getScanById(scanId);
    res.status(200).json({ scan });
  });

  return router;
}
