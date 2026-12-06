import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function BackendErrorBanner() {
  const { connectionError, dataMode, setDataMode, refreshWorkspaceData, apiBaseUrl } = useApp();

  if (!connectionError) return null;

  return (
    <div
      role="alert"
      className="mb-6 rounded-lg border border-red-500/30 bg-red-950/25 p-4 text-sm text-slate-200"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-medium text-red-200">Backend API connection unavailable</p>
            <p className="text-slate-300 leading-relaxed">{connectionError}</p>
            <p className="font-mono text-xs text-slate-400">
              Configured endpoint base: {apiBaseUrl || '(same-origin /api)'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void refreshWorkspaceData()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#161B26] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry Connection
          </button>
          {dataMode === 'live' && (
            <button
              type="button"
              onClick={() => setDataMode('demo')}
              className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500 transition-colors whitespace-nowrap"
            >
              Switch to Demo Mode
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
