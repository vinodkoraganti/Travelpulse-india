import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Bus, Plane } from 'lucide-react';
import type { DataType, SingleMode, TrendLabel } from '../../types/api';

export function Card({
  children,
  className = '',
  padding = 'p-5',
}: {
  children: ReactNode;
  className?: string;
  padding?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] ${padding} ${className}`}
    >
      {children}
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function DataTypeBadge({ dataType, label }: { dataType?: DataType | string; label?: string }) {
  const text = label || dataType || 'DEMO DATA — SIMULATED';
  const isReal = dataType === 'Real';
  const isImported = dataType === 'Imported';
  const isMixed = dataType === 'Mixed';

  const classes = isReal
    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
    : isImported
      ? 'border-cyan-200 bg-cyan-50 text-cyan-700'
      : isMixed
        ? 'border-violet-200 bg-violet-50 text-violet-700'
        : 'border-amber-200 bg-amber-50 text-amber-800';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${classes}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          isReal ? 'bg-emerald-500' : isImported ? 'bg-cyan-500' : isMixed ? 'bg-violet-500' : 'bg-amber-500'
        }`}
      />
      {text}
    </span>
  );
}

export function ModeBadge({ mode }: { mode: SingleMode | string | null | undefined }) {
  if (!mode) return <span className="text-xs text-slate-400">—</span>;
  const isFlight = mode === 'flight';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${
        isFlight ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200/70' : 'bg-cyan-50 text-cyan-700 ring-1 ring-cyan-200/70'
      }`}
    >
      {isFlight ? <Plane className="h-3 w-3" /> : <Bus className="h-3 w-3" />}
      {isFlight ? 'Flight' : 'Bus'}
    </span>
  );
}

export function TrendBadge({
  trend,
  value,
}: {
  trend?: TrendLabel | null;
  value?: number | null;
}) {
  if (value === null || value === undefined) {
    return <span className="text-xs text-slate-400">—</span>;
  }
  const normalized = trend || (value > 1 ? 'Rising' : value < -1 ? 'Falling' : 'Stable');
  const isRising = normalized === 'Rising' || value > 0;
  const isFalling = normalized === 'Falling' || value < 0;

  const classes =
    normalized === 'Stable'
      ? 'bg-slate-100 text-slate-600'
      : isRising
        ? 'bg-rose-50 text-rose-700'
        : isFalling
          ? 'bg-emerald-50 text-emerald-700'
          : 'bg-slate-100 text-slate-600';

  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${classes}`}>
      {normalized === 'Stable' ? (
        <ArrowRight className="h-3 w-3" />
      ) : isRising ? (
        <ArrowUpRight className="h-3 w-3" />
      ) : (
        <ArrowDownRight className="h-3 w-3" />
      )}
      {value > 0 ? `+${value.toFixed(1)}%` : `${value.toFixed(1)}%`}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: string }) {
  const s = severity.toLowerCase();
  const classes =
    s === 'high'
      ? 'bg-rose-50 text-rose-700 border-rose-200'
      : s === 'medium'
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : s === 'info'
          ? 'bg-cyan-50 text-cyan-700 border-cyan-200'
          : 'bg-emerald-50 text-emerald-700 border-emerald-200';
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${classes}`}>
      {severity}
    </span>
  );
}

export function StatCard({
  label,
  value,
  subtext,
  change,
  trend,
  icon,
  accent = 'blue',
}: {
  label: string;
  value: string;
  subtext?: string;
  change?: number | null;
  trend?: TrendLabel | null;
  icon?: ReactNode;
  accent?: 'blue' | 'cyan' | 'navy' | 'emerald';
}) {
  const iconBg =
    accent === 'cyan'
      ? 'bg-cyan-50 text-cyan-600'
      : accent === 'emerald'
        ? 'bg-emerald-50 text-emerald-600'
        : accent === 'navy'
          ? 'bg-slate-100 text-slate-800'
          : 'bg-blue-50 text-blue-600';

  return (
    <Card className="flex flex-col justify-between transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-500">{label}</span>
        {icon && <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${iconBg}`}>{icon}</div>}
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-2">
        <span className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">{value}</span>
        {change !== undefined && change !== null && <TrendBadge trend={trend} value={change} />}
      </div>
      {subtext && <p className="mt-2 text-xs text-slate-500">{subtext}</p>}
    </Card>
  );
}
