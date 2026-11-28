import { Fragment } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, CheckCircle2, CircleHelp, HardHat, Truck, UserRound } from 'lucide-react';
import type { ForecastDashboard, ResourceKey } from './types';
import { EmptyState, LegendDot, Panel, StatCard } from './shared';
import { CHART_BOX, RESOURCE_COLORS, axisTick, formatDate, formatRange, gridStroke, num, tooltipStyle } from './format';
import { LEVEL_LABELS, TIGHT_FROM_PCT, calendarDate, capacityRows, labelEvery, weekdayLetter, type CapacityLevel } from './capacityCalendar.logic';

const ICONS = { trucks: Truck, drivers: UserRound, helpers: HardHat } as const;

export default function ResourcePlanningTab({ data }: { data: ForecastDashboard }) {
  const plan = data.resources;
  const known = plan.status === 'ok';
  const hasAvailability = !plan.availabilityError;
  const byKey = Object.fromEntries(plan.resources.map((r) => [r.key, r])) as Partial<Record<ResourceKey, (typeof plan.resources)[number]>>;
  const shortages = plan.resources.filter((r) => r.shortage > 0);
  const unknown = !known || !hasAvailability;

  const kpi = (key: ResourceKey, label: string) => {
    const r = byKey[key];
    return <StatCard label={label} icon={ICONS[key]} accent={RESOURCE_COLORS[key]} value={r ? num(r.peakRequired) : 'N/A'} muted={!r}
      description={r ? (hasAvailability ? `${r.usableOnPeak} available on ${formatDate(r.peakDate)}` : `Busiest day ${formatDate(r.peakDate)}`) : 'Not enough crew records'} />;
  };

  const trend = plan.weekly.map((week) => ({ label: formatRange(week.start, week.end), trucks: week.required?.trucks ?? null, drivers: week.required?.drivers ?? null, helpers: week.required?.helpers ?? null }));

  return <div className="space-y-5">
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {kpi('trucks', 'Estimated Trucks')}
      {kpi('drivers', 'Drivers Needed')}
      {kpi('helpers', 'Helpers Needed')}
      <StatCard label="Potential Shortage" icon={unknown ? CircleHelp : shortages.length ? AlertTriangle : CheckCircle2} accent={unknown ? '#64748b' : shortages.length ? '#d97706' : '#059669'}
        value={unknown ? 'Unknown' : shortages.length ? shortages.map((r) => r.label).join(', ') : 'None'} muted={unknown}
        tone={unknown ? undefined : shortages.length ? 'warning' : 'positive'}
        description={unknown ? (known ? 'Availability could not be loaded' : 'Not enough crew records') : shortages.length ? shortages.map((r) => `−${r.shortage} on ${formatDate(r.worstShortageDate)}`).join(' · ') : 'Enough trucks and crew'} />
    </div>

    {!known ? <EmptyState text={plan.message ?? 'Resource requirements cannot be estimated.'} /> : <>
      <div className="grid grid-cols-1 items-stretch gap-5 xl:grid-cols-5">
        <Panel title="Resource Requirements Trend" className="xl:col-span-3"
          action={<div className="flex flex-wrap gap-3"><LegendDot color={RESOURCE_COLORS.trucks} label="Trucks" /><LegendDot color={RESOURCE_COLORS.drivers} label="Drivers" dashed /><LegendDot color={RESOURCE_COLORS.helpers} label="Helpers" /></div>}>
          <div className={CHART_BOX}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend} margin={{ top: 12, right: 16, bottom: 4, left: -16 }}>
                <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={axisTick} tickLine={false} minTickGap={16} />
                <YAxis allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                {(['trucks', 'drivers', 'helpers'] as const).map((key) => <Line key={key} dataKey={key} name={key[0].toUpperCase() + key.slice(1)} stroke={RESOURCE_COLORS[key]} strokeWidth={2} strokeDasharray={key === 'drivers' ? '6 4' : undefined} dot={{ r: key === 'drivers' ? 3 : 4, fill: '#fff', strokeWidth: 2 }} isAnimationActive={false} />)}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Resource Breakdown" className="xl:col-span-2">
          <div className="flex flex-1 flex-col justify-center gap-7">
            {plan.resources.map((r) => {
              const ratio = hasAvailability && r.usableOnPeak > 0 ? Math.min(100, (r.peakRequired / r.usableOnPeak) * 100) : 0;
              const Icon = ICONS[r.key];
              return <div key={r.key} className="flex items-center gap-4">
                <Icon size={24} className="shrink-0 text-[#1a1f6e]" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-800">{r.label}</p>
                  <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio)} aria-label={`${r.label}: needed as a share of available`}>
                    <div className={`h-full rounded-full ${r.shortage > 0 ? 'bg-amber-500' : ''}`} style={{ width: `${ratio}%`, ...(r.shortage > 0 ? {} : { backgroundColor: RESOURCE_COLORS[r.key] }) }} />
                  </div>
                </div>
                <span className="w-24 shrink-0 text-right text-sm font-bold tabular-nums text-[#0b0f4a]">
                  {hasAvailability && r.utilizationPct !== null ? `${r.utilizationPct}%` : `${r.peakRequired} needed`}
                </span>
              </div>;
            })}
          </div>
        </Panel>
      </div>

      <CapacityCalendarPanel daily={plan.daily} />
    </>}
  </div>;
}

/** Capacity Calendar colours: light → dark as a day fills up, so the levels differ in lightness as well as hue. */
const LEVEL_COLORS: Record<CapacityLevel, string> = { none: '#e2e8f0', ok: '#86efac', tight: '#f59e0b', short: '#dc2626' };

/**
 * Capacity Calendar (spec bms/0024, part 9): every day of the forecast period, per resource,
 * coloured by how much of what's usable is needed: OK, Tight (70–100%), Short (more than usable).
 */
function CapacityCalendarPanel({ daily }: { daily: ForecastDashboard['resources']['daily'] }) {
  const rows = capacityRows(daily);
  const dates = rows?.[0]?.cells.map((cell) => cell.date) ?? [];
  const every = labelEvery(dates.length);
  const showWeekdays = dates.length <= 31;
  // Label column, then one column per day: at least 12px each, so 90 days scroll inside the panel instead of shrinking to slivers.
  const columns = { gridTemplateColumns: `minmax(7.5rem, auto) repeat(${dates.length}, minmax(12px, 1fr))` };
  return <Panel title="Capacity Calendar" subtitle="How full each day is for trucks, drivers and helpers. Hover a day for the figures."
    action={<div className="flex flex-wrap gap-3">
      {(['ok', 'tight', 'short', 'none'] as CapacityLevel[]).map((level) => <span key={level} className="inline-flex items-center gap-1.5 text-sm text-slate-600">
        <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: LEVEL_COLORS[level] }} aria-hidden="true" />
        {LEVEL_LABELS[level]}{level === 'tight' ? ` (${TIGHT_FROM_PCT}–100%)` : ''}
      </span>)}
    </div>}>
    {!rows
      ? <EmptyState height="min-h-[120px]" text="Fleet and crew availability isn't known for this period, so days can't be rated." />
      : <>
        <div className="overflow-x-auto pb-1" aria-hidden="true" data-testid="capacity-calendar">
          <div className="grid min-w-full gap-[3px]" style={columns}>
            <div />
            {dates.map((date, index) => <div key={date} className="relative h-4 text-[11px] leading-4 text-slate-500">
              {index % every === 0 && <span className="absolute left-0 whitespace-nowrap">{calendarDate(date)}</span>}
            </div>)}
            {showWeekdays && <>
              <div />
              {dates.map((date) => <div key={date} className="text-center text-[10px] leading-4 text-slate-400">{weekdayLetter(date)}</div>)}
            </>}
            {rows.map((row) => {
              const Icon = ICONS[row.key];
              return <Fragment key={row.key}>
                <div className="flex items-center gap-2 pr-3">
                  <Icon size={16} className="shrink-0" style={{ color: RESOURCE_COLORS[row.key] }} aria-hidden="true" />
                  <div className="min-w-0 leading-tight">
                    <p className="text-sm font-medium text-slate-800">{row.label}</p>
                    <p className={`whitespace-nowrap text-xs ${row.short ? 'font-semibold text-red-700' : row.tight ? 'text-amber-700' : 'text-slate-500'}`}>{row.summary}</p>
                  </div>
                </div>
                {row.cells.map((cell) => <div key={cell.date} title={cell.text} className="h-8 rounded-[3px]" style={{ backgroundColor: LEVEL_COLORS[cell.level] }} />)}
              </Fragment>;
            })}
          </div>
        </div>
        {/* The colours are hidden from screen readers; this says the same in words. */}
        <ul className="sr-only">
          {rows.map((row) => {
            const flagged = row.cells.filter((cell) => cell.level === 'short' || cell.level === 'tight');
            return <li key={row.key}>{row.label}: {row.summary}{flagged.length ? `. ${flagged.map((cell) => cell.text).join('; ')}.` : '.'}</li>;
          })}
        </ul>
      </>}
  </Panel>;
}
