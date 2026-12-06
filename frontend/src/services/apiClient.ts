import {
  ApiErrorBody,
  ApiErrorDetail,
  DetectedIssue,
  DiagnosticReport,
  IssueSeverity,
  IssueStatus,
  Pagination,
  Project,
  ProjectCheck,
  ProjectCheckInput,
  RegisterProjectInput,
  Scan,
  ScanComparison,
  StartScanOptions,
} from '../types/silentguard';

const DEFAULT_API_BASE_URL = 'http://localhost:4000/api/v1';

export class ApiConnectionError extends Error {
  public readonly endpoint: string;
  public readonly statusCode?: number;
  public readonly code?: string;
  public readonly details?: ApiErrorDetail[];
  public readonly requestId?: string;

  constructor(
    message: string,
    endpoint: string,
    options?: {
      statusCode?: number;
      code?: string;
      details?: ApiErrorDetail[];
      requestId?: string;
    }
  ) {
    super(message);
    this.name = 'ApiConnectionError';
    this.endpoint = endpoint;
    this.statusCode = options?.statusCode;
    this.code = options?.code;
    this.details = options?.details;
    this.requestId = options?.requestId;
  }
}

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (typeof configured === 'string' && configured.trim().length > 0) {
    return configured.trim().replace(/\/$/, '');
  }
  return DEFAULT_API_BASE_URL;
}

export function parseApiErrorBody(
  body: unknown,
  fallbackStatus?: number
): {
  message: string;
  code?: string;
  details?: ApiErrorDetail[];
  requestId?: string;
} {
  if (body && typeof body === 'object' && 'error' in body) {
    const wrapped = (body as Partial<ApiErrorBody>).error;
    if (wrapped && typeof wrapped === 'object') {
      const baseMessage =
        typeof wrapped.message === 'string' && wrapped.message.trim().length > 0
          ? wrapped.message
          : fallbackStatus
            ? `Backend returned HTTP ${fallbackStatus}`
            : 'Unexpected backend error';
      const detailSuffix =
        Array.isArray(wrapped.details) && wrapped.details.length > 0
          ? ` (${wrapped.details.map((d) => `${d.field}: ${d.issue}`).join('; ')})`
          : '';
      return {
        message: `${baseMessage}${detailSuffix}`,
        code: typeof wrapped.code === 'string' ? wrapped.code : undefined,
        details: Array.isArray(wrapped.details) ? wrapped.details : undefined,
        requestId: typeof wrapped.requestId === 'string' ? wrapped.requestId : undefined,
      };
    }
  }

  return {
    message: fallbackStatus ? `Backend returned HTTP ${fallbackStatus}` : 'Unexpected backend error',
  };
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${path}`;

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiConnectionError(
      `Unable to reach the SilentGuard API at ${baseUrl}. Ensure the backend server is running and CORS is enabled, or switch to Demo Mode.`,
      path,
      { code: 'NETWORK_UNREACHABLE' }
    );
  }

  if (!response.ok) {
    let parsed = parseApiErrorBody(null, response.status);
    try {
      const errBody: unknown = await response.json();
      parsed = parseApiErrorBody(errBody, response.status);
    } catch {
      // Non-JSON error body; retain HTTP status message.
    }

    throw new ApiConnectionError(parsed.message, path, {
      statusCode: response.status,
      code: parsed.code,
      details: parsed.details,
      requestId: parsed.requestId,
    });
  }

  return (await response.json()) as T;
}

export interface ListIssuesParams {
  severity?: IssueSeverity | '';
  status?: IssueStatus | '';
  limit?: number;
  offset?: number;
}

export const silentGuardApi = {
  async listProjects(
    limit = 20,
    offset = 0
  ): Promise<{ items: Project[]; pagination: Pagination }> {
    const query = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
    });
    return requestJson<{ items: Project[]; pagination: Pagination }>(
      `/projects?${query.toString()}`,
      { method: 'GET' }
    );
  },

  async createProject(input: RegisterProjectInput): Promise<Project> {
    const data = await requestJson<{ project: Project }>('/projects', {
      method: 'POST',
      body: JSON.stringify({
        name: input.name,
        url: input.url,
      }),
    });
    return data.project;
  },

  async getProject(projectId: string): Promise<Project> {
    const data = await requestJson<{ project: Project }>(
      `/projects/${encodeURIComponent(projectId)}`,
      { method: 'GET' }
    );
    return data.project;
  },

  async listProjectChecks(projectId: string): Promise<ProjectCheck[]> {
    const data = await requestJson<{ items: ProjectCheck[] }>(
      `/projects/${encodeURIComponent(projectId)}/checks`,
      { method: 'GET' }
    );
    return data.items;
  },

  async saveProjectChecks(
    projectId: string,
    checks: ProjectCheckInput[]
  ): Promise<ProjectCheck[]> {
    const data = await requestJson<{ items: ProjectCheck[] }>(
      `/projects/${encodeURIComponent(projectId)}/checks`,
      {
        method: 'PUT',
        body: JSON.stringify({ checks }),
      }
    );
    return data.items;
  },

  async startProjectScan(
    projectId: string,
    options?: StartScanOptions
  ): Promise<Scan> {
    const data = await requestJson<{ scan: Scan }>(
      `/projects/${encodeURIComponent(projectId)}/scans`,
      {
        method: 'POST',
        body: JSON.stringify(options ? { options } : {}),
      }
    );
    return data.scan;
  },

  async getScan(scanId: string): Promise<Scan> {
    const data = await requestJson<{ scan: Scan }>(
      `/scans/${encodeURIComponent(scanId)}`,
      { method: 'GET' }
    );
    return data.scan;
  },

  async listProjectScans(
    projectId: string,
    limit = 20,
    offset = 0
  ): Promise<{ items: Scan[]; pagination: Pagination }> {
    const query = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
    });
    return requestJson<{ items: Scan[]; pagination: Pagination }>(
      `/projects/${encodeURIComponent(projectId)}/scans?${query.toString()}`,
      { method: 'GET' }
    );
  },

  async listScanIssues(
    scanId: string,
    params?: ListIssuesParams
  ): Promise<{ items: DetectedIssue[]; pagination: Pagination }> {
    const query = new URLSearchParams({
      limit: String(params?.limit ?? 50),
      offset: String(params?.offset ?? 0),
    });
    if (params?.severity) query.set('severity', params.severity);
    if (params?.status) query.set('status', params.status);

    return requestJson<{ items: DetectedIssue[]; pagination: Pagination }>(
      `/scans/${encodeURIComponent(scanId)}/issues?${query.toString()}`,
      { method: 'GET' }
    );
  },

  async getDiagnosticReport(scanId: string): Promise<DiagnosticReport> {
    const data = await requestJson<{ report: DiagnosticReport }>(
      `/scans/${encodeURIComponent(scanId)}/report`,
      { method: 'GET' }
    );
    return data.report;
  },

  async compareScans(
    currentScanId: string,
    baselineScanId: string
  ): Promise<ScanComparison> {
    const query = new URLSearchParams({ against: baselineScanId });
    const data = await requestJson<{ comparison: ScanComparison }>(
      `/scans/${encodeURIComponent(currentScanId)}/compare?${query.toString()}`,
      { method: 'GET' }
    );
    return data.comparison;
  },
};
