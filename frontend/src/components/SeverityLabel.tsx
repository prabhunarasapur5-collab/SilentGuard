import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  HelpCircle,
  Info,
  Loader2,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import {
  IssueConfidence,
  IssueSeverity,
  IssueStatus,
  ScanStatus,
} from '../types/silentguard';

const SEVERITY_META: Record<
  IssueSeverity,
  { label: string; textClass: string; Icon: typeof AlertOctagon }
> = {
  [IssueSeverity.Critical]: {
    label: 'Critical',
    textClass: 'text-red-400',
    Icon: AlertOctagon,
  },
  [IssueSeverity.High]: {
    label: 'High',
    textClass: 'text-orange-400',
    Icon: ShieldAlert,
  },
  [IssueSeverity.Medium]: {
    label: 'Medium',
    textClass: 'text-amber-400',
    Icon: AlertTriangle,
  },
  [IssueSeverity.Low]: {
    label: 'Low',
    textClass: 'text-sky-400',
    Icon: Info,
  },
  [IssueSeverity.Info]: {
    label: 'Info',
    textClass: 'text-slate-400',
    Icon: Info,
  },
};

export function SeverityLabel({ severity }: { severity: IssueSeverity }) {
  const { label, textClass, Icon } = SEVERITY_META[severity];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${textClass}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

const CONFIDENCE_META: Record<IssueConfidence, { label: string; textClass: string }> = {
  [IssueConfidence.High]: { label: 'High confidence', textClass: 'text-slate-200' },
  [IssueConfidence.Medium]: { label: 'Medium confidence', textClass: 'text-amber-300/90' },
  [IssueConfidence.Low]: { label: 'Low confidence', textClass: 'text-slate-400' },
};

export function ConfidenceLabel({ confidence }: { confidence: IssueConfidence }) {
  const meta = CONFIDENCE_META[confidence];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${meta.textClass}`}>
      {confidence === IssueConfidence.High ? (
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
      ) : (
        <HelpCircle className="h-3.5 w-3.5 text-amber-400 shrink-0" aria-hidden="true" />
      )}
      <span>{meta.label}</span>
    </span>
  );
}

const ISSUE_STATUS_META: Record<IssueStatus, { label: string; textClass: string }> = {
  [IssueStatus.New]: { label: 'New', textClass: 'text-red-300' },
  [IssueStatus.Persistent]: { label: 'Persistent', textClass: 'text-amber-300' },
  [IssueStatus.Resolved]: { label: 'Resolved', textClass: 'text-emerald-400' },
};

export function IssueStatusLabel({ status }: { status: IssueStatus }) {
  const meta = ISSUE_STATUS_META[status];
  return (
    <span className={`text-xs font-medium whitespace-nowrap ${meta.textClass}`}>
      {meta.label}
    </span>
  );
}

const SCAN_STATUS_META: Record<
  ScanStatus,
  { label: string; textClass: string; Icon: typeof CheckCircle2; spin?: boolean }
> = {
  [ScanStatus.Queued]: {
    label: 'Queued',
    textClass: 'text-slate-300',
    Icon: Clock,
  },
  [ScanStatus.Running]: {
    label: 'Running',
    textClass: 'text-blue-400',
    Icon: Loader2,
    spin: true,
  },
  [ScanStatus.Completed]: {
    label: 'Completed',
    textClass: 'text-emerald-400',
    Icon: CheckCircle2,
  },
  [ScanStatus.Failed]: {
    label: 'Failed',
    textClass: 'text-red-400',
    Icon: XCircle,
  },
  [ScanStatus.Cancelled]: {
    label: 'Cancelled',
    textClass: 'text-slate-400',
    Icon: XCircle,
  },
};

export function ScanStatusLabel({ status }: { status: ScanStatus }) {
  const { label, textClass, Icon, spin } = SCAN_STATUS_META[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${textClass}`}>
      <Icon className={`h-3.5 w-3.5 shrink-0 ${spin ? 'animate-spin' : ''}`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function DemoDataBadge({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded border border-amber-500/30 bg-amber-950/40 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide text-amber-300 whitespace-nowrap ${className}`}
    >
      Demo data
    </span>
  );
}
