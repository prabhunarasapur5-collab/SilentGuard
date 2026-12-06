import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  DataMode,
  DetectedIssue,
  DiagnosticReport,
  Project,
  ProjectCheck,
  ProjectCheckInput,
  RegisterProjectInput,
  Scan,
  ScanComparison,
  ScanKind,
  ScanStageId,
  ScanStatus,
  StartScanOptions,
} from '../types/silentguard';
import { ApiConnectionError, getApiBaseUrl, silentGuardApi } from '../services/apiClient';
import { demoProvider, SCAN_PIPELINE_STAGES } from '../data/demoProvider';
import { compareScans as compareDemoScans } from '../utils/comparison';

export type AppRoute =
  | { page: 'landing' }
  | { page: 'dashboard' }
  | { page: 'add-website' }
  | { page: 'project-details'; projectId: string }
  | { page: 'scan-progress'; scanId: string }
  | { page: 'scan-results'; scanId: string }
  | { page: 'diagnostic-report'; scanId: string }
  | { page: 'history'; projectId?: string };

export interface DiagnosticReportLoadResult {
  report: DiagnosticReport | null;
  notReady: boolean;
  error: string | null;
}

interface AppContextValue {
  route: AppRoute;
  navigate: (next: AppRoute) => void;
  dataMode: DataMode;
  setDataMode: (mode: DataMode) => void;
  projects: Project[];
  scans: Scan[];
  checksByProject: Record<string, ProjectCheck[]>;
  issuesByScan: Record<string, DetectedIssue[]>;
  loadingData: boolean;
  connectionError: string | null;
  clearConnectionError: () => void;
  refreshWorkspaceData: () => Promise<void>;
  registerProject: (
    input: RegisterProjectInput,
    initialChecks?: ProjectCheckInput[]
  ) => Promise<Project | null>;
  loadProjectChecks: (projectId: string) => Promise<ProjectCheck[]>;
  saveProjectChecks: (
    projectId: string,
    checks: ProjectCheckInput[]
  ) => Promise<{ checks: ProjectCheck[] | null; error: string | null }>;
  startScanForProject: (
    project: Project,
    options?: StartScanOptions
  ) => Promise<Scan | null>;
  refreshScanById: (scanId: string) => Promise<Scan | null>;
  loadScanIssues: (scanId: string) => Promise<DetectedIssue[]>;
  loadDiagnosticReport: (scanId: string) => Promise<DiagnosticReportLoadResult>;
  loadScanComparison: (
    currentScanId: string,
    baselineScanId: string
  ) => Promise<ScanComparison | null>;
  getProjectById: (projectId: string) => Project | undefined;
  getScanById: (scanId: string) => Scan | undefined;
  getScansForProject: (projectId: string) => Scan[];
  apiBaseUrl: string;
}

const AppContext = createContext<AppContextValue | null>(null);

function resolveInitialRoute(): AppRoute {
  if (typeof window === 'undefined') return { page: 'landing' };
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1') {
    return { page: 'dashboard' };
  }
  const hash = window.location.hash.replace(/^#/, '');
  if (hash === '/dashboard') return { page: 'dashboard' };
  if (hash === '/projects/new') return { page: 'add-website' };
  if (hash === '/history') return { page: 'history' };
  return { page: 'landing' };
}

function resolveInitialDataMode(): DataMode {
  const envDefault = import.meta.env.VITE_DEFAULT_DATA_MODE;
  return envDefault === 'live' ? 'live' : 'demo';
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const initialMode = resolveInitialDataMode();
  const [route, setRoute] = useState<AppRoute>(resolveInitialRoute);
  const [dataMode, setDataModeState] = useState<DataMode>(initialMode);
  const [projects, setProjects] = useState<Project[]>(() =>
    initialMode === 'demo' ? demoProvider.getInitialProjects() : []
  );
  const [scans, setScans] = useState<Scan[]>(() =>
    initialMode === 'demo' ? demoProvider.getInitialScans() : []
  );
  const [checksByProject, setChecksByProject] = useState<Record<string, ProjectCheck[]>>(() =>
    initialMode === 'demo' ? demoProvider.getInitialChecks() : {}
  );
  const [issuesByScan, setIssuesByScan] = useState<Record<string, DetectedIssue[]>>(() =>
    initialMode === 'demo' ? demoProvider.getInitialIssues() : {}
  );
  const [loadingData, setLoadingData] = useState(initialMode === 'live');
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const activeTimersRef = useRef<number[]>([]);
  const mountedLiveFetchRef = useRef(false);
  const scansRef = useRef<Scan[]>(scans);
  const checksByProjectRef = useRef<Record<string, ProjectCheck[]>>(checksByProject);
  const issuesByScanRef = useRef<Record<string, DetectedIssue[]>>(issuesByScan);

  useLayoutEffect(() => {
    scansRef.current = scans;
  }, [scans]);

  useLayoutEffect(() => {
    checksByProjectRef.current = checksByProject;
  }, [checksByProject]);

  useLayoutEffect(() => {
    issuesByScanRef.current = issuesByScan;
  }, [issuesByScan]);

  const clearTimers = useCallback(() => {
    activeTimersRef.current.forEach((id) => window.clearTimeout(id));
    activeTimersRef.current = [];
  }, []);

  const clearConnectionError = useCallback(() => {
    setConnectionError((prev) => (prev === null ? prev : null));
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  const navigate = useCallback((next: AppRoute) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const refreshWorkspaceData = useCallback(
    async (targetMode?: DataMode) => {
      const activeMode = targetMode ?? dataMode;
      setLoadingData(true);
      setConnectionError(null);

      try {
        if (activeMode === 'demo') {
          setProjects(demoProvider.getInitialProjects());
          setScans(demoProvider.getInitialScans());
          setChecksByProject(demoProvider.getInitialChecks());
          setIssuesByScan(demoProvider.getInitialIssues());
        } else {
          const { items: fetchedProjects } = await silentGuardApi.listProjects(20, 0);
          setProjects(fetchedProjects);
          const scanPages = await Promise.all(
            fetchedProjects.map((p) => silentGuardApi.listProjectScans(p.id, 20, 0))
          );
          setScans(scanPages.flatMap((page) => page.items));
          setChecksByProject({});
          setIssuesByScan({});
        }
      } catch (err) {
        if (err instanceof ApiConnectionError) {
          setConnectionError(err.message);
        } else {
          setConnectionError(
            'Unable to connect to the SilentGuard REST API. Switch to Demo Mode to inspect sample workflows.'
          );
        }
        if (activeMode === 'live') {
          setProjects([]);
          setScans([]);
          setChecksByProject({});
          setIssuesByScan({});
        }
      } finally {
        setLoadingData(false);
      }
    },
    [dataMode]
  );

  // Automatically fetch projects when booting directly in Live Mode.
  useEffect(() => {
    if (initialMode === 'live' && !mountedLiveFetchRef.current) {
      mountedLiveFetchRef.current = true;
      void refreshWorkspaceData('live');
    }
  }, [initialMode, refreshWorkspaceData]);

  const setDataMode = useCallback(
    (nextMode: DataMode) => {
      clearTimers();
      if (nextMode === 'live') {
        setProjects([]);
        setScans([]);
        setChecksByProject({});
        setIssuesByScan({});
      }
      setDataModeState(nextMode);
      void refreshWorkspaceData(nextMode);
    },
    [clearTimers, refreshWorkspaceData]
  );

  const registerProject = useCallback(
    async (
      input: RegisterProjectInput,
      initialChecks?: ProjectCheckInput[]
    ): Promise<Project | null> => {
      setConnectionError(null);

      if (dataMode === 'demo') {
        const now = new Date().toISOString();
        const projectId = `proj-demo-${Date.now()}`;
        const savedChecks: ProjectCheck[] = (initialChecks ?? []).map((chk, idx) => ({
          ...chk,
          id: `chk-${Date.now()}-${idx}`,
        }));

        const created: Project = {
          id: projectId,
          name: input.name,
          url: input.url,
          createdAt: now,
          updatedAt: now,
          checksCount: savedChecks.length,
          latestScan: null,
        };

        setProjects((prev) => [created, ...prev]);
        setChecksByProject((prev) => ({ ...prev, [projectId]: savedChecks }));
        return created;
      }

      try {
        let created = await silentGuardApi.createProject(input);
        if (initialChecks && initialChecks.length > 0) {
          const savedChecks = await silentGuardApi.saveProjectChecks(created.id, initialChecks);
          setChecksByProject((prev) => ({ ...prev, [created.id]: savedChecks }));
          created = { ...created, checksCount: savedChecks.length };
        }
        setProjects((prev) => [created, ...prev]);
        return created;
      } catch (err) {
        const msg =
          err instanceof ApiConnectionError
            ? err.message
            : 'Failed to register project with the backend API.';
        setConnectionError(msg);
        return null;
      }
    },
    [dataMode]
  );

  const loadProjectChecks = useCallback(
    async (projectId: string): Promise<ProjectCheck[]> => {
      if (dataMode === 'demo') {
        return checksByProjectRef.current[projectId] ?? [];
      }
      try {
        const items = await silentGuardApi.listProjectChecks(projectId);
        setChecksByProject((prev) => ({ ...prev, [projectId]: items }));
        return items;
      } catch (err) {
        const msg =
          err instanceof ApiConnectionError
            ? err.message
            : 'Unable to load configured checks from backend.';
        setConnectionError(msg);
        return checksByProjectRef.current[projectId] ?? [];
      }
    },
    [dataMode]
  );

  const saveProjectChecks = useCallback(
    async (
      projectId: string,
      checks: ProjectCheckInput[]
    ): Promise<{ checks: ProjectCheck[] | null; error: string | null }> => {
      if (dataMode === 'demo') {
        const saved: ProjectCheck[] = checks.map((chk, idx) => ({
          ...chk,
          id: `chk-${projectId}-${Date.now()}-${idx}`,
        }));
        setChecksByProject((prev) => ({ ...prev, [projectId]: saved }));
        setProjects((prev) =>
          prev.map((p) =>
            p.id === projectId
              ? { ...p, checksCount: saved.length, updatedAt: new Date().toISOString() }
              : p
          )
        );
        return { checks: saved, error: null };
      }

      try {
        setConnectionError(null);
        const saved = await silentGuardApi.saveProjectChecks(projectId, checks);
        setChecksByProject((prev) => ({ ...prev, [projectId]: saved }));
        setProjects((prev) =>
          prev.map((p) =>
            p.id === projectId
              ? { ...p, checksCount: saved.length, updatedAt: new Date().toISOString() }
              : p
          )
        );
        return { checks: saved, error: null };
      } catch (err) {
        const msg =
          err instanceof ApiConnectionError
            ? err.message
            : 'Unable to save project checks to backend.';
        setConnectionError(msg);
        return { checks: null, error: msg };
      }
    },
    [dataMode]
  );

  const refreshScanById = useCallback(
    async (scanId: string): Promise<Scan | null> => {
      if (dataMode === 'demo') {
        return scansRef.current.find((s) => s.id === scanId) ?? null;
      }

      try {
        const updatedScan = await silentGuardApi.getScan(scanId);
        setScans((prev) => {
          const exists = prev.some((s) => s.id === updatedScan.id);
          return exists
            ? prev.map((s) => (s.id === updatedScan.id ? updatedScan : s))
            : [updatedScan, ...prev];
        });

        setProjects((prev) =>
          prev.map((p) =>
            p.id === updatedScan.projectId
              ? {
                  ...p,
                  latestScan: {
                    id: updatedScan.id,
                    status: updatedScan.status,
                    healthScore: updatedScan.summary?.healthScore ?? null,
                    completedAt: updatedScan.completedAt,
                  },
                }
              : p
          )
        );

        if (updatedScan.status === ScanStatus.Completed) {
          try {
            const { items } = await silentGuardApi.listScanIssues(updatedScan.id, {
              limit: 50,
              offset: 0,
            });
            setIssuesByScan((prev) => ({ ...prev, [updatedScan.id]: items }));
          } catch {
            // Issue fetch will retry when user opens ScanResultsPage.
          }
          try {
            const refreshedProject = await silentGuardApi.getProject(updatedScan.projectId);
            setProjects((prev) =>
              prev.map((p) => (p.id === refreshedProject.id ? refreshedProject : p))
            );
          } catch {
            // Project metadata already updated optimistically above.
          }
        }

        return updatedScan;
      } catch (err) {
        const msg =
          err instanceof ApiConnectionError
            ? err.message
            : 'Unable to poll scan status from backend.';
        setConnectionError(msg);
        return null;
      }
    },
    [dataMode]
  );

  const startScanForProject = useCallback(
    async (project: Project, options?: StartScanOptions): Promise<Scan | null> => {
      setConnectionError(null);
      clearTimers();

      if (dataMode === 'live') {
        try {
          const liveScan = await silentGuardApi.startProjectScan(project.id, options);
          setScans((prev) => [liveScan, ...prev]);
          setProjects((prev) =>
            prev.map((p) =>
              p.id === project.id
                ? {
                    ...p,
                    latestScan: {
                      id: liveScan.id,
                      status: liveScan.status,
                      healthScore: liveScan.summary?.healthScore ?? null,
                      completedAt: liveScan.completedAt,
                    },
                  }
                : p
            )
          );
          navigate({ page: 'scan-progress', scanId: liveScan.id });
          return liveScan;
        } catch (err) {
          const msg =
            err instanceof ApiConnectionError
              ? err.message
              : 'Could not start scan: backend service unreachable.';
          setConnectionError(msg);
          return null;
        }
      }

      const existingProjectScans = scansRef.current.filter((s) => s.projectId === project.id);
      const scanKind = existingProjectScans.length === 0 ? ScanKind.Baseline : ScanKind.FollowUp;
      const scanId = `scan-demo-${Date.now()}`;
      const projectChecks = checksByProjectRef.current[project.id] ?? [];
      const demoOutcome = demoProvider.createDemoCompletedScan(
        project,
        scanId,
        scanKind,
        projectChecks
      );

      const initialScan: Scan = {
        ...demoOutcome.scan,
        status: ScanStatus.Queued,
        startedAt: new Date().toISOString(),
        completedAt: null,
        progress: {
          stage: ScanStageId.Queued,
          percent: 5,
          message: `Demo scan queued for ${project.url}.`,
        },
        summary: null,
        error: null,
      };

      setScans((prev) => [initialScan, ...prev]);
      setProjects((prev) =>
        prev.map((p) =>
          p.id === project.id
            ? {
                ...p,
                latestScan: {
                  id: scanId,
                  status: ScanStatus.Running,
                  healthScore: null,
                  completedAt: null,
                },
              }
            : p
        )
      );
      navigate({ page: 'scan-progress', scanId });

      const stepDelayMs = 550;
      const totalSteps = SCAN_PIPELINE_STAGES.length;

      SCAN_PIPELINE_STAGES.forEach((stageMeta, index) => {
        const timerId = window.setTimeout(() => {
          const isFinal = index === totalSteps - 1;
          if (!isFinal) {
            setScans((prev) =>
              prev.map((s) =>
                s.id === scanId
                  ? {
                      ...s,
                      status: ScanStatus.Running,
                      progress: {
                        stage: stageMeta.id,
                        percent: stageMeta.percent,
                        message: stageMeta.runningMessage,
                      },
                    }
                  : s
              )
            );
            return;
          }

          const finishedAt = new Date().toISOString();
          const finalScan: Scan = {
            ...demoOutcome.scan,
            startedAt: initialScan.startedAt,
            completedAt: finishedAt,
          };

          setScans((prev) => prev.map((s) => (s.id === scanId ? finalScan : s)));
          setIssuesByScan((prev) => ({ ...prev, [scanId]: demoOutcome.issues }));
          setProjects((prev) =>
            prev.map((p) =>
              p.id === project.id
                ? {
                    ...p,
                    updatedAt: finishedAt,
                    latestScan: {
                      id: scanId,
                      status: ScanStatus.Completed,
                      healthScore: finalScan.summary?.healthScore ?? null,
                      completedAt: finishedAt,
                    },
                  }
                : p
            )
          );
        }, (index + 1) * stepDelayMs);

        activeTimersRef.current.push(timerId);
      });

      return initialScan;
    },
    [clearTimers, dataMode, navigate]
  );

  const loadScanIssues = useCallback(
    async (scanId: string): Promise<DetectedIssue[]> => {
      if (dataMode === 'demo') {
        return issuesByScanRef.current[scanId] ?? [];
      }

      try {
        setConnectionError((prev) => (prev === null ? prev : null));
        const { items } = await silentGuardApi.listScanIssues(scanId, {
          limit: 50,
          offset: 0,
        });
        setIssuesByScan((prev) => ({ ...prev, [scanId]: items }));
        return items;
      } catch (err) {
        const msg =
          err instanceof ApiConnectionError
            ? err.message
            : 'Unable to retrieve scan issues from backend.';
        setConnectionError(msg);
        return issuesByScanRef.current[scanId] ?? [];
      }
    },
    [dataMode]
  );

  const loadDiagnosticReport = useCallback(
    async (scanId: string): Promise<DiagnosticReportLoadResult> => {
      if (dataMode === 'demo') {
        const scan = scansRef.current.find((s) => s.id === scanId);
        if (!scan) {
          return { report: null, notReady: false, error: `Demo scan ${scanId} was not found.` };
        }
        const issues = issuesByScanRef.current[scanId] ?? [];
        return {
          report: demoProvider.buildDiagnosticReport(scan, issues),
          notReady: false,
          error: null,
        };
      }

      try {
        setConnectionError((prev) => (prev === null ? prev : null));
        const report = await silentGuardApi.getDiagnosticReport(scanId);
        return { report, notReady: false, error: null };
      } catch (err) {
        if (
          err instanceof ApiConnectionError &&
          err.statusCode === 409 &&
          err.code === 'REPORT_NOT_READY'
        ) {
          return {
            report: null,
            notReady: true,
            error: err.message,
          };
        }
        const msg =
          err instanceof ApiConnectionError
            ? err.message
            : 'Unable to retrieve diagnostic report from backend.';
        setConnectionError(msg);
        return { report: null, notReady: false, error: msg };
      }
    },
    [dataMode]
  );

  const loadScanComparison = useCallback(
    async (currentScanId: string, baselineScanId: string): Promise<ScanComparison | null> => {
      if (dataMode === 'demo') {
        const baselineScan = scansRef.current.find((s) => s.id === baselineScanId);
        const currentScan = scansRef.current.find((s) => s.id === currentScanId);
        if (!baselineScan || !currentScan) return null;
        return compareDemoScans(
          baselineScan,
          currentScan,
          issuesByScanRef.current[baselineScanId] ?? [],
          issuesByScanRef.current[currentScanId] ?? []
        );
      }

      try {
        setConnectionError((prev) => (prev === null ? prev : null));
        return await silentGuardApi.compareScans(currentScanId, baselineScanId);
      } catch (err) {
        const msg =
          err instanceof ApiConnectionError
            ? err.message
            : 'Unable to load scan comparison from backend.';
        setConnectionError(msg);
        return null;
      }
    },
    [dataMode]
  );

  const getProjectById = useCallback(
    (projectId: string) => projects.find((p) => p.id === projectId),
    [projects]
  );

  const getScanById = useCallback(
    (scanId: string) => scans.find((s) => s.id === scanId),
    [scans]
  );

  const getScansForProject = useCallback(
    (projectId: string) =>
      scans
        .filter((s) => s.projectId === projectId)
        .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()),
    [scans]
  );

  const refreshWorkspace = useCallback(
    () => refreshWorkspaceData(),
    [refreshWorkspaceData]
  );

  const apiBaseUrl = getApiBaseUrl();

  const contextValue = useMemo<AppContextValue>(
    () => ({
      route,
      navigate,
      dataMode,
      setDataMode,
      projects,
      scans,
      checksByProject,
      issuesByScan,
      loadingData,
      connectionError,
      clearConnectionError,
      refreshWorkspaceData: refreshWorkspace,
      registerProject,
      loadProjectChecks,
      saveProjectChecks,
      startScanForProject,
      refreshScanById,
      loadScanIssues,
      loadDiagnosticReport,
      loadScanComparison,
      getProjectById,
      getScanById,
      getScansForProject,
      apiBaseUrl,
    }),
    [
      apiBaseUrl,
      checksByProject,
      clearConnectionError,
      connectionError,
      dataMode,
      getProjectById,
      getScanById,
      getScansForProject,
      issuesByScan,
      loadDiagnosticReport,
      loadProjectChecks,
      loadScanComparison,
      loadScanIssues,
      loadingData,
      navigate,
      projects,
      refreshScanById,
      refreshWorkspace,
      registerProject,
      route,
      saveProjectChecks,
      scans,
      setDataMode,
      startScanForProject,
    ]
  );

  return (
    <AppContext.Provider value={contextValue}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return ctx;
}
