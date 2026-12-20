import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Info,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type {
  ConnectionStatus,
  ReleaseDecision,
  RiskSeverity,
} from '../../shared/types/release';

export function DecisionIndicator({
  decision,
  size = 'md',
}: {
  decision: ReleaseDecision;
  size?: 'sm' | 'md' | 'lg';
}) {
  const styles: Record<
    ReleaseDecision,
    { bg: string; text: string; border: string; label: string; Icon: typeof CheckCircle2 }
  > = {
    GO: {
      bg: 'bg-[#16A34A]/10',
      text: 'text-[#16A34A]',
      border: 'border-[#16A34A]/30',
      label: 'GO — Ready to Ship',
      Icon: CheckCircle2,
    },
    INVESTIGATE: {
      bg: 'bg-[#D97706]/10',
      text: 'text-[#D97706]',
      border: 'border-[#D97706]/30',
      label: 'INVESTIGATE — Risks Active',
      Icon: AlertTriangle,
    },
    HOLD: {
      bg: 'bg-[#DC2626]/10',
      text: 'text-[#DC2626]',
      border: 'border-[#DC2626]/30',
      label: 'HOLD — Do Not Ship',
      Icon: XCircle,
    },
    INCOMPLETE: {
      bg: 'bg-slate-100',
      text: 'text-slate-700',
      border: 'border-slate-300',
      label: 'INCOMPLETE — Insufficient Data',
      Icon: HelpCircle,
    },
  };

  const cfg = styles[decision];
  const Icon = cfg.Icon;
  const padding =
    size === 'lg'
      ? 'px-3.5 py-1.5 text-sm'
      : size === 'sm'
        ? 'px-2 py-0.5 text-xs'
        : 'px-2.5 py-1 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border font-semibold whitespace-nowrap shrink-0 ${cfg.bg} ${cfg.text} ${cfg.border} ${padding}`}
    >
      <Icon className={size === 'lg' ? 'w-4 h-4' : 'w-3.5 h-3.5'} aria-hidden="true" />
      <span>{size === 'sm' ? decision : cfg.label}</span>
    </span>
  );
}

export function SeverityIndicator({ severity }: { severity: RiskSeverity }) {
  const config: Record<
    RiskSeverity,
    { text: string; bg: string; border: string; label: string; Icon: typeof ShieldAlert }
  > = {
    critical: {
      text: 'text-[#DC2626]',
      bg: 'bg-[#DC2626]/8',
      border: 'border-[#DC2626]/25',
      label: 'Critical',
      Icon: XCircle,
    },
    high: {
      text: 'text-[#D97706]',
      bg: 'bg-[#D97706]/8',
      border: 'border-[#D97706]/25',
      label: 'High',
      Icon: AlertTriangle,
    },
    medium: {
      text: 'text-[#4F46E5]',
      bg: 'bg-[#6366F1]/8',
      border: 'border-[#6366F1]/25',
      label: 'Medium',
      Icon: Info,
    },
    low: {
      text: 'text-[#475467]',
      bg: 'bg-slate-100',
      border: 'border-slate-200',
      label: 'Low',
      Icon: Info,
    },
  };

  const c = config[severity];
  const Icon = c.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium border whitespace-nowrap shrink-0 ${c.bg} ${c.text} ${c.border}`}
    >
      <Icon className="w-3 h-3" aria-hidden="true" />
      <span>{c.label}</span>
    </span>
  );
}

export function ConnectionStatusLabel({ status }: { status: ConnectionStatus }) {
  const map: Record<ConnectionStatus, { label: string; color: string }> = {
    connected: { label: 'Connected', color: 'text-[#16A34A]' },
    partial: { label: 'Partial Coverage', color: 'text-[#D97706]' },
    permission_denied: { label: 'Permission Denied', color: 'text-[#DC2626]' },
    disconnected: { label: 'Disconnected', color: 'text-[#667085]' },
    error: { label: 'API Error', color: 'text-[#DC2626]' },
    unsupported: { label: 'Unsupported API', color: 'text-[#D97706]' },
  };
  const item = map[status];
  return <span className={`text-xs font-semibold ${item.color}`}>{item.label}</span>;
}

export function DemoDataNotice({
  isDemo,
  liveAvailable,
  onSwitchMode,
}: {
  isDemo: boolean;
  liveAvailable: boolean;
  onSwitchMode?: () => void;
}) {
  if (!isDemo) return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#101828] text-slate-100 border-b border-slate-800 text-xs"
    >
      <div className="flex items-center gap-2.5">
        <span className="font-mono font-semibold tracking-wide text-amber-300">
          DEMO DATA — NOT LIVE ATLASSIAN DATA
        </span>
        <span className="text-slate-400 hidden sm:inline">·</span>
        <span className="text-slate-300">
          Evaluating realistic fixtures for project NOVA using the live deterministic ShipShield risk engine.
        </span>
      </div>
      {liveAvailable && onSwitchMode ? (
        <button
          type="button"
          onClick={onSwitchMode}
          className="px-2.5 py-1 rounded bg-[#6366F1] hover:bg-[#4F46E5] text-white font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          Switch to Live Jira Data
        </button>
      ) : null}
    </div>
  );
}

export function LoadingSkeletonPanel({ rows = 4 }: { rows?: number }) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
      <div className="h-5 w-48 bg-slate-200 rounded animate-pulse" />
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-10 bg-slate-100 rounded animate-pulse" />
        ))}
      </div>
    </div>
  );
}
