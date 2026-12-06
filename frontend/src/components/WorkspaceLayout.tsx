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

  const activeNavIndex = navItems.findIndex((item) => item.active);

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between bg-[#0D0F16] border-r border-white/[0.08]">
      <div className="flex flex-col overflow-y-auto">
        <div className="flex h-16 items-center justify-between px-5 border-b border-white/[0.08]">
          <button
            type="button"
            onClick={() => {
              navigate({ page: 'landing' });
              setMobileMenuOpen(false);
            }}
            className="sg-press flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md"
          >
            <BrandMark size={22} />
            <span className="font-display text-base font-bold tracking-[-0.025em] text-[#F8FAFC] whitespace-nowrap">
              SilentGuard
            </span>
          </button>
          <button
            type="button"
            aria-label="Close navigation drawer"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden sg-press rounded-md p-1.5 text-[#94A3B8] hover:bg-[#171A24] hover:text-[#F8FAFC]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Workspace navigation" className="px-3 py-4">
          <div className="relative flex flex-col gap-1">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-9 rounded-md border border-white/[0.1] bg-[#171A24] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-[transform,opacity] duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={{
                opacity: activeNavIndex >= 0 ? 1 : 0,
                transform: `translateY(${Math.max(0, activeNavIndex) * 40}px)`,
              }}
            >
              <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-blue-500" />
            </div>

            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  disabled={item.disabled}
                  title={item.title}
                  onClick={item.onClick}
                  className={`sg-press relative z-10 flex h-9 w-full items-center gap-3 rounded-md border px-3 text-sm font-medium whitespace-nowrap ${
                    item.disabled
                      ? 'border-transparent text-slate-600 cursor-not-allowed'
                      : item.active
                        ? 'border-transparent text-[#F8FAFC]'
                        : 'border-transparent text-[#94A3B8] hover:border-white/[0.06] hover:bg-[#171A24]/60 hover:text-[#F8FAFC]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${item.active ? 'text-blue-400' : ''}`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <div className="mt-2 px-5 pt-4 border-t border-white/[0.08]">
          <p className="text-xs font-medium text-[#94A3B8] mb-3 tabular-nums">
            Registered Websites ({projects.length})
          </p>
          {projects.length === 0 ? (
            <p className="text-xs text-[#94A3B8] py-2">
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
                      className={`sg-press relative flex w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-xs ${
                        isSelected
                          ? 'border-white/[0.1] bg-[#171A24] text-[#F8FAFC] font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]'
                          : 'border-transparent text-[#94A3B8] hover:border-white/[0.06] hover:bg-[#171A24]/60 hover:text-[#F8FAFC]'
                      }`}
                    >
                      {isSelected && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-r-full bg-blue-500"
                        />
                      )}
                      <span className="truncate">{proj.name}</span>
                      <span className="font-mono tabular-nums text-[11px] text-[#94A3B8] shrink-0">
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

      <div className="border-t border-white/[0.08] p-4 space-y-3">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
              <Server className="h-3.5 w-3.5 text-[#94A3B8]" aria-hidden="true" />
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
            className="relative grid grid-cols-2 rounded-lg bg-[#090A0F] p-1 border border-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]"
          >
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-md bg-blue-600 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition-transform duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                dataMode === 'live' ? 'translate-x-full' : 'translate-x-0'
              }`}
            />
            <button
              type="button"
              onClick={() => setDataMode('demo')}
              className={`sg-press relative z-10 rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap ${
                dataMode === 'demo'
                  ? 'text-[#F8FAFC]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              Demo Mode
            </button>
            <button
              type="button"
              onClick={() => setDataMode('live')}
              className={`sg-press relative z-10 rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap ${
                dataMode === 'live'
                  ? 'text-[#F8FAFC]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              Live API
            </button>
          </div>
          <p
            data-testid="sidebar-connection-status"
            className={`text-[11px] leading-snug ${
              dataMode === 'live' && connectionError ? 'text-red-400' : 'text-[#94A3B8]'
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
          className="sg-press flex w-full items-center gap-2 rounded-md border border-transparent px-3 py-2 text-xs text-[#94A3B8] hover:border-white/[0.08] hover:bg-[#171A24] hover:text-[#F8FAFC]"
        >
          <Home className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Product Overview</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#090A0F] text-[#F8FAFC] flex">
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {renderSidebarContent()}
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-white/[0.08] bg-[#090A0F]/95 backdrop-blur px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden sg-press rounded-md p-2 text-slate-300 hover:bg-[#171A24] hover:text-[#F8FAFC]"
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
                        ? 'font-medium text-[#F8FAFC]'
                        : 'text-[#94A3B8]'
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
              className="sg-press font-medium text-amber-300 underline underline-offset-2 hover:text-white whitespace-nowrap"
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
