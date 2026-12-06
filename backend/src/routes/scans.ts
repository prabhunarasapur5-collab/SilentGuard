import { Router } from 'express';
import type { DiagnosticService } from '../diagnostics/diagnosticService';
import type { ComparisonService } from '../services/comparisonService';
import type { ScanService } from '../services/scanService';

export interface ScansRouterDeps {
  scanService: ScanService;
  comparisonService: ComparisonService;
  diagnosticService: DiagnosticService;
}

export function createScansRouter(deps: ScansRouterDeps): Router {
  const router = Router();

  router.get('/scans/:scanId', (req, res) => {
    const scanId = String(req.params.scanId);
    const scan = deps.scanService.getScanById(scanId);
    res.status(200).json({ scan });
  });

  router.get('/scans/:scanId/issues', (req, res) => {
    const scanId = String(req.params.scanId);
    const result = deps.scanService.listScanIssues(scanId, req.query);
    res.status(200).json(result);
  });

  router.get('/scans/:scanId/report', (req, res) => {
    const scanId = String(req.params.scanId);
    const report = deps.diagnosticService.getReportForScan(scanId);
    res.status(200).json({ report });
  });

  router.get('/scans/:scanId/compare', (req, res) => {
    const scanId = String(req.params.scanId);
    const comparison = deps.comparisonService.compareScans(scanId, req.query);
    res.status(200).json({ comparison });
  });

  return router;
}
