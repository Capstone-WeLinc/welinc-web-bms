import type { ReactNode } from 'react';
import { Sparkles } from 'lucide-react';
import KPICard from '../../shared/KpiCard';

type IconType = typeof Sparkles;

/**
 * Card used for every section. The body grows to fill the card and the footer is
 * pinned to the bottom, so cards in the same row line up at equal height.
 */
export function Panel({ title, subtitle, action, className = '', children, icon: Icon, footer }: {
  title: string; subtitle?: ReactNode; action?: ReactNode; className?: string; children: ReactNode; icon?: IconType; footer?: ReactNode;
}) {
  return <article className={`flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(26,31,110,0.12)] ${className}`}>
    <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
      <div className="flex min-w-0 items-start gap-3">
        {Icon && <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1a1f6e] to-[#3159c8] text-white shadow-sm"><Icon size={18} aria-hidden="true" /></span>}
        <div className="min-w-0">
          <h3 className="text-lg font-bold text-slate-900">{title}</h3>
          {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
    <div className="flex flex-1 flex-col px-5 py-4 sm:px-6">{children}</div>
    {footer && <footer className="mt-auto border-t border-slate-100 bg-slate-50/60 px-5 py-3 sm:px-6">{footer}</footer>}
  </article>;
}

/**
 * KPI tile: the same shared KPICard (dashboard-compact) that the Admin Dashboard uses, with the same
 * behaviour as on every other BMS page: it lifts slightly with a bigger shadow on hover (spec bms/0024).
 */
export function StatCard({ label, value, description, icon, accent, muted = false, tone }: {
  label: string; value: string; description?: ReactNode; icon: IconType; accent: string; muted?: boolean; tone?: 'positive' | 'negative' | 'warning';
}) {
  const valueClassName = muted ? 'text-slate-400' : tone === 'positive' ? 'text-emerald-700' : tone === 'negative' ? 'text-red-700' : tone === 'warning' ? 'text-amber-700' : undefined;
  return <KPICard variant="dashboard-compact" label={label} value={value} icon={icon} iconColor={accent} description={description} valueClassName={valueClassName} />;
}

export function EmptyState({ text, height = 'min-h-[180px]' }: { text: ReactNode; height?: string }) {
  return <div className={`flex ${height} flex-1 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-5 text-center text-sm text-slate-500`}>{text}</div>;
}

export function LegendDot({ color, label, dashed = false }: { color: string; label: string; dashed?: boolean }) {
  return <span className="inline-flex items-center gap-1.5 text-sm text-slate-600">
    {dashed
      ? <span className="w-4 border-t-2 border-dashed" style={{ borderColor: color }} aria-hidden="true" />
      : <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />}
    {label}
  </span>;
}
