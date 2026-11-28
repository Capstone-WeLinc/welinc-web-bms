import { AlertTriangle, CalendarDays, CheckCircle2, Info, Layers, Lightbulb, OctagonAlert, ShieldAlert, Sparkles, TrendingUp, Users } from 'lucide-react';
import type { AiInsightsResponse, ForecastDashboard, InsightItem, InsightSet, Severity } from './types';
import { EmptyState, Panel } from './shared';

/**
 * Potential Risks (spec bms/0024, part 10): high first. Laid out like Key Insights (icon, text,
 * tag on the right, divided rows); each severity has its own icon shape as well as colour.
 */
const SEVERITY_ORDER: Record<Severity, number> = { high: 0, medium: 1, low: 2 };
const SEVERITY_STYLE: Record<Severity, { label: string; Icon: typeof AlertTriangle; tag: string; icon: string; count: string }> = {
  high: { label: 'High', Icon: OctagonAlert, tag: 'bg-red-100 text-red-800', icon: 'bg-red-100 text-red-600', count: 'text-red-700' },
  medium: { label: 'Medium', Icon: AlertTriangle, tag: 'bg-amber-100 text-amber-800', icon: 'bg-amber-100 text-amber-600', count: 'text-amber-700' },
  low: { label: 'Low', Icon: Info, tag: 'bg-slate-100 text-slate-700', icon: 'bg-slate-100 text-slate-500', count: 'text-slate-600' },
};

const CATEGORY_ICON = { demand: TrendingUp, service: Layers, peak: CalendarDays, operations: Users } as const satisfies Record<InsightItem['category'], unknown>;
/** Tag shown beside each insight: what kind of response it calls for. */
/** The icon shares its tag's colour so each row reads as one message. */
const CATEGORY_TAG: Record<InsightItem['category'], { label: string; className: string; iconClassName: string }> = {
  demand: { label: 'Action', className: 'bg-blue-100 text-blue-800', iconClassName: 'bg-blue-100 text-blue-600' },
  operations: { label: 'Action', className: 'bg-blue-100 text-blue-800', iconClassName: 'bg-blue-100 text-blue-600' },
  peak: { label: 'Plan', className: 'bg-violet-100 text-violet-800', iconClassName: 'bg-violet-100 text-violet-600' },
  service: { label: 'Monitor', className: 'bg-amber-100 text-amber-800', iconClassName: 'bg-amber-100 text-amber-600' },
};

export default function AiInsightsTab({ data, ai, loading }: {
  data: ForecastDashboard;
  ai: AiInsightsResponse | null;
  loading: boolean;
}) {
  const demand = data.demand;
  if (!demand || data.dataQuality.trainingBookings === 0) {
    return <EmptyState text="No meaningful insights yet: there is no booking history to forecast from." height="min-h-[260px]" />;
  }
  const set: InsightSet = ai?.status === 'ok' && ai.insights ? ai.insights : data.systemInsights;
  const risks = [...set.risks].sort((a, b) => (SEVERITY_ORDER[a.severity] ?? 1) - (SEVERITY_ORDER[b.severity] ?? 1));
  const counts = { high: 0, medium: 0, low: 0 } as Record<Severity, number>;
  risks.forEach((item) => { counts[item.severity in counts ? item.severity : 'medium'] += 1; });

  return <div className="space-y-5">
    <div className="grid grid-cols-1 items-stretch gap-5 xl:grid-cols-5">
      {/* A. Key insights */}
      <Panel title="Key Insights" className="xl:col-span-3" action={<Sparkles size={18} className="text-[#d4a72c]" aria-hidden="true" />}>
        {loading ? <ListSkeleton /> : set.keyInsights.length ? <ul className="divide-y divide-slate-100">
          {set.keyInsights.map((item, index) => {
            const Icon = CATEGORY_ICON[item.category] ?? TrendingUp;
            const tag = CATEGORY_TAG[item.category] ?? CATEGORY_TAG.demand;
            return <li key={`${index}-${item.title}`} className="flex items-center gap-4 py-3.5 first:pt-0 last:pb-0">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${tag.iconClassName}`}><Icon size={18} aria-hidden="true" /></span>
              <p className="min-w-0 flex-1 text-sm leading-6 text-slate-700">{item.detail || item.title}</p>
              <span className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold ${tag.className}`}>{tag.label}</span>
            </li>;
          })}
        </ul> : <EmptyState height="min-h-[120px]" text="No key insights for this forecast." />}
      </Panel>

      {/* B. Recommended actions */}
      <Panel title="Recommended Actions" className="xl:col-span-2" action={<Lightbulb size={18} className="text-[#d4a72c]" aria-hidden="true" />}>
        {loading ? <ListSkeleton /> : set.recommendedActions.length ? <ul className="space-y-4">
          {set.recommendedActions.map((item, index) => <li key={`${index}-${item.action}`} className="flex items-start gap-3 text-sm leading-6 text-slate-700">
            <CheckCircle2 size={20} className="mt-0.5 shrink-0 fill-emerald-600 text-white" aria-hidden="true" />{item.action}
          </li>)}
        </ul> : <EmptyState height="min-h-[120px]" text="No actions are needed for this forecast." />}
      </Panel>
    </div>

    {/* C. Potential risks: what could go wrong, most severe first. Until now only in the PDF/CSV export. */}
    <Panel title="Potential Risks" action={!loading && risks.length > 0
      ? <span className="flex items-center gap-2 text-sm font-medium">
        {(['high', 'medium', 'low'] as Severity[]).filter((level) => counts[level] > 0).map((level, index) => <span key={level} className={SEVERITY_STYLE[level].count}>
          {index > 0 && <span className="mr-2 text-slate-300" aria-hidden="true">·</span>}{counts[level]} {SEVERITY_STYLE[level].label.toLowerCase()}
        </span>)}
      </span>
      : <ShieldAlert size={18} className="text-[#d4a72c]" aria-hidden="true" />}>
      {loading ? <ListSkeleton /> : risks.length ? <ul className="divide-y divide-slate-100" data-testid="ai-risks">
        {risks.map((item, index) => {
          const style = SEVERITY_STYLE[item.severity] ?? SEVERITY_STYLE.medium;
          return <li key={`${index}-${item.risk}`} className="flex items-center gap-4 py-3.5 first:pt-0 last:pb-0">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${style.icon}`}><style.Icon size={18} aria-hidden="true" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900">{item.risk}</p>
              {item.detail && <p className="mt-0.5 text-sm leading-6 text-slate-600">{item.detail}</p>}
            </div>
            <span className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold ${style.tag}`}>{style.label}<span className="sr-only"> risk</span></span>
          </li>;
        })}
      </ul> : <EmptyState height="min-h-[120px]" text="No risks were found for this forecast." />}
    </Panel>
  </div>;
}

function ListSkeleton() {
  return <div className="space-y-3" aria-hidden="true">{[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />)}</div>;
}
