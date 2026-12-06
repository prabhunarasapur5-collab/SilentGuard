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
            <p className="text-[#F8FAFC]/85 leading-relaxed">{connectionError}</p>
            <p className="font-mono text-xs text-[#94A3B8]">
              Configured endpoint base: {apiBaseUrl || '(same-origin /api)'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void refreshWorkspaceData()}
            className="sg-press inline-flex items-center gap-1.5 rounded-md border border-white/[0.1] bg-[#171A24] px-3 py-2 text-xs font-medium text-[#F8FAFC] hover:border-white/[0.18] hover:bg-[#1E2230] whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry Connection
          </button>
          {dataMode === 'live' && (
            <button
              type="button"
              onClick={() => setDataMode('demo')}
              className="sg-press rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-500 whitespace-nowrap"
            >
              Switch to Demo Mode
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
