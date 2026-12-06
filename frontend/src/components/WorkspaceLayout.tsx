import React, { useState } from 'react';
import {
  Activity,
  FileText,
  GitCompare,
  Home,
  LayoutDashboard,
  Menu,
  Plus,
  Server,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BrandMark } from './BrandMark';
import { BackendErrorBanner } from './BackendErrorBanner';
import { ScanStatus } from '../types/silentguard';
import { getScanTotalIssues } from '../utils/filtering';

interface WorkspaceLayoutProps {
  breadcrumbs: string[];
  primaryAction?: React.ReactNode;
  children: React.ReactNode;
}

export function WorkspaceLayout({
  breadcrumbs,
  primaryAction,
  children,
}: WorkspaceLayoutProps) {
  const {
    route,
    navigate,
    dataMode,
    setDataMode,
    projects,
    scans,
    connectionError,
    getScansForProject,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const latestCompletedScan = scans
    .filter((s) => s.status === ScanStatus.Completed)
    .sort(
      (a, b) =>
        new Date(b.completedAt ?? b.startedAt).getTime() -
        new Date(a.completedAt ?? a.startedAt).getTime()
    )[0];

  const navItems: Array<{
    label: string;
    icon: typeof LayoutDashboard;
    active: boolean;
    disabled?: boolean;
    title?: string;
    onClick: () => void;
  }> = [
    {
      label: 'Dashboard',
      icon: LayoutDashboard,
      active: route.page === 'dashboard',
      onClick: () => {
        navigate({ page: 'dashboard' });
        setMobileMenuOpen(false);
      },
    },
    {
      label: 'Add Website',
      icon: Plus,
      active: route.page === 'add-website',
      onClick: () => {
        navigate({ page: 'add-website' });
        setMobileMenuOpen(false);
      },
    },
    {
      label: 'History & Compare',
      icon: GitCompare,
      active: route.page === 'history',
      onClick: () => {
        navigate({ page: 'history' });
        setMobileMenuOpen(false);
      },
    },
    {
      label: 'Latest Results',
      icon: Activity,
      active: route.page === 'scan-results' || route.page === 'scan-progress',
      disabled: !latestCompletedScan,
      title: latestCompletedScan ? undefined : 'Complete a scan to inspect results',
      onClick: () => {
        if (!latestCompletedScan) return;
        navigate({ page: 'scan-results', scanId: latestCompletedScan.id });
        setMobileMenuOpen(false);
      },
    },
    {
      label: 'Diagnostic Report',
      icon: FileText,
      active: route.page === 'diagnostic-report',
      disabled: !latestCompletedScan,
      title: latestCompletedScan ? undefined : 'Complete a scan to view a diagnostic report',
      onClick: () => {
        if (!latestCompletedScan) return;
        navigate({ page: 'diagnostic-report', scanId: latestCompletedScan.id });
        setMobileMenuOpen(false);
      },
    },
  ];

  const liveStatusText =
    dataMode === 'demo'
      ? 'Viewing isolated Demo data. Not live production results.'
      : connectionError
        ? 'Backend disconnected — unable to reach REST API.'
        : 'Connected to external REST API backend.';

  const liveBadgeText =
    dataMode === 'demo'
      ? 'DEMO DATA'
      : connectionError
        ? 'DISCONNECTED'
        : 'LIVE API';

  const liveBadgeColor =
    dataMode === 'demo'
      ? 'text-amber-400'
      : connectionError
        ? 'text-red-400'
        : 'text-emerald-400';

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between bg-[#0E1118] border-r border-[#1F2735]">
      <div className="flex flex-col overflow-y-auto">
        <div className="flex h-16 items-center justify-between px-5 border-b border-[#1F2735]">
          <button
            type="button"
            onClick={() => {
              navigate({ page: 'landing' });
              setMobileMenuOpen(false);
            }}
            className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md"
          >
            <BrandMark size={22} />
            <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
              SilentGuard
            </span>
          </button>
          <button
            type="button"
            aria-label="Close navigation drawer"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Workspace navigation" className="px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                disabled={item.disabled}
                title={item.title}
                onClick={item.onClick}
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  item.disabled
                    ? 'text-slate-600 cursor-not-allowed'
                    : item.active
                      ? 'bg-blue-600/15 text-blue-400'
                      : 'text-slate-300 hover:bg-[#161B26] hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-4 px-5 pt-4 border-t border-[#1F2735]">
          <p className="text-xs font-medium text-slate-400 mb-2.5">
            Registered Websites ({projects.length})
          </p>
          {projects.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">
              {dataMode === 'live'
                ? 'No projects loaded from backend.'
                : 'No projects registered yet.'}
            </p>
          ) : (
            <ul className="space-y-1">
              {projects.map((proj) => {
                const isSelected =
                  route.page === 'project-details' && route.projectId === proj.id;
                const latestScan = getScansForProject(proj.id)[0];
                const score = proj.latestScan?.healthScore ?? latestScan?.summary?.healthScore ?? null;
                const issueCount = latestScan?.summary ? getScanTotalIssues(latestScan.summary) : null;
                const statusBadge =
                  score !== null
                    ? `${score}%`
                    : issueCount !== null
                      ? `${issueCount} iss`
                      : proj.latestScan?.status === ScanStatus.Running ||
                          proj.latestScan?.status === ScanStatus.Queued
                        ? 'Scanning'
                        : '--';

                return (
                  <li key={proj.id}>
                    <button
                      type="button"
                      onClick={() => {
                        navigate({ page: 'project-details', projectId: proj.id });
                        setMobileMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors ${
                        isSelected
                          ? 'bg-[#161B26] text-white font-medium'
                          : 'text-slate-400 hover:bg-[#141923] hover:text-slate-200'
                      }`}
                    >
                      <span className="truncate">{proj.name}</span>
                      <span className="font-mono tabular-nums text-[11px] text-slate-500 shrink-0">
                        {statusBadge}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <div className="border-t border-[#1F2735] p-4 space-y-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
              <Server className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              Data Source
            </span>
            <span
              data-testid="sidebar-connection-badge"
              className={`font-mono text-[11px] ${liveBadgeColor}`}
            >
              {liveBadgeText}
            </span>
          </div>
          <div
            role="group"
            aria-label="Data source mode"
            className="grid grid-cols-2 gap-1 rounded-md bg-[#161B26] p-1 border border-[#1F2735]"
          >
            <button
              type="button"
              onClick={() => setDataMode('demo')}
              className={`rounded px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                dataMode === 'demo'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Demo Mode
            </button>
            <button
              type="button"
              onClick={() => setDataMode('live')}
              className={`rounded px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                dataMode === 'live'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Live API
            </button>
          </div>
          <p
            data-testid="sidebar-connection-status"
            className={`text-[11px] leading-snug ${
              dataMode === 'live' && connectionError ? 'text-red-400' : 'text-slate-500'
            }`}
          >
            {liveStatusText}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            navigate({ page: 'landing' });
            setMobileMenuOpen(false);
          }}
          className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-slate-400 hover:bg-[#161B26] hover:text-slate-200 transition-colors"
        >
          <Home className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Product Overview</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0B0D12] text-[#E6EAF2] flex">
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {renderSidebarContent()}
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#1F2735] bg-[#0B0D12]/95 backdrop-blur px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-md p-2 text-slate-300 hover:bg-[#161B26] hover:text-white"
            >
              <Menu className="h-5 w-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={`${crumb}-${idx}`}>
                  {idx > 0 && (
                    <span className="text-slate-600" aria-hidden="true">
                      /
                    </span>
                  )}
                  <span
                    className={`truncate ${
                      idx === breadcrumbs.length - 1
                        ? 'font-medium text-white'
                        : 'text-slate-400'
                    }`}
                  >
                    {crumb}
                  </span>
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">{primaryAction}</div>
        </header>

        {dataMode === 'demo' && (
          <div className="border-b border-amber-500/20 bg-amber-950/20 px-4 sm:px-6 lg:px-8 py-2 text-xs text-amber-200/90 flex flex-wrap items-center justify-between gap-2">
            <span>
              Demo data active — displaying local sample fixtures for interface evaluation, not verified live backend results.
            </span>
            <button
              type="button"
              onClick={() => setDataMode('live')}
              className="font-medium text-amber-300 underline underline-offset-2 hover:text-white whitespace-nowrap"
            >
              Switch to Live REST API
            </button>
          </div>
        )}

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 lg:py-8 max-w-[1320px] w-full mx-auto sg-page-enter">
          <BackendErrorBanner />
          {children}
        </main>
      </div>
    </div>
  );
}
