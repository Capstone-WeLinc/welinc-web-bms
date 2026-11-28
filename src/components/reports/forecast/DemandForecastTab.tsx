import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CalendarDays, Gauge, ShieldCheck, Target } from 'lucide-react';
import type { ForecastDashboard } from './types';
import { EmptyState, LegendDot, Panel, StatCard } from './shared';
import { ACTUAL_COLOR, CHART_BOX, FORECAST_COLOR, axisTick, formatRange, gridStroke, num, pct, tooltipStyle } from './format';
import { bookedProgress, dailyAriaLabel, dailyRows, dayLabel, dayTickInterval, peakDates, type BookedProgress, type DailyForecastPoint, type DailyRow } from './dailyForecast.logic';

/** Day-by-Day Forecast colours (spec bms/0024): booked work in the Actual blue, the rest in the Forecast gold. */
const BOOKED_COLOR = ACTUAL_COLOR;
const BOOKED_PEAK_COLOR = '#1a1f6e';
const EXPECTED_COLOR = '#ecd393';
const EXPECTED_PEAK_COLOR = FORECAST_COLOR;

export default function DemandForecastTab({ data }: { data: ForecastDashboard }) {
  const demand = data.demand!;
  const backtest = data.evaluation.backtest;
  const change = demand.previousPeriod.changePct;

  const trend = demand.weekly.map((week) => ({
    label: `${formatRange(week.start, week.end)}${week.days < 7 ? ` (${week.days}d)` : ''}`,
    actual: week.actual, forecast: week.forecast,
  }));
  const firstForecastLabel = trend.find((point) => point.forecast !== null && point.actual === null)?.label;

  const peakLabel = demand.peakWeek ? formatRange(demand.peakWeek.start, demand.peakWeek.end) : demand.peakPattern ? `${demand.peakPattern.weekday}s` : 'N/A';
  const peakNote = demand.peakWeek
    ? `~${num(demand.peakWeek.bookings)} bookings · ${pct(demand.peakWeek.sharePct)} of period`
    : demand.peakPattern ? `~${num(demand.peakPattern.bookings)} each · weeks are even` : 'No peak in the forecast';

  const trendLabel = change === null ? 'N/A' : change >= 10 ? 'Increasing' : change <= -10 ? 'Decreasing' : 'Stable';
  const previousDays = demand.previousPeriod.days;
  // "Mon, Nov 30 · ~1.5": the single day with the most expected bookings (a peak of 0 is no peak).
  const busiestDay = demand.peakDay && demand.peakDay.bookings > 0 ? `${dayLabel(demand.peakDay.date, true)} · ~${num(demand.peakDay.bookings)}` : 'N/A';

  return <div className="space-y-5">
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard label="Forecasted Bookings" value={num(demand.totalForecast)} icon={CalendarDays} accent="#3159c8"
        description={change === null ? 'No previous period to compare' : <span className={change >= 0 ? 'font-semibold text-emerald-700' : 'font-semibold text-red-700'}>{change >= 0 ? '▲' : '▼'} {pct(Math.abs(change))} vs. previous {demand.previousPeriod.days} days</span>} />
      <StatCard label="Expected Demand" value={demand.demandLevel?.level ?? 'N/A'} icon={Gauge} accent="#6d28d9" muted={!demand.demandLevel}
        description={demand.demandLevel ? 'Compared to historical data' : 'Too few bookings to classify'} />
      <StatCard label="Peak Demand Period" value={peakLabel} icon={Target} accent="#d4a72c" description={peakNote} />
      <StatCard label="Forecast Reliability" icon={ShieldCheck} accent="#059669" muted={!backtest.available}
        value={backtest.available ? (backtest.mape !== null ? `${num(backtest.mape)}% MAPE` : `±${num(backtest.mae)}/day`) : 'Not measured'}
        description={backtest.available ? 'Based on backtesting' : 'Needs more booking history'} />
    </div>

    <div className="grid grid-cols-1 items-stretch gap-5 xl:grid-cols-3">
      <Panel title="Historical vs. Forecasted Bookings" className="xl:col-span-2"
        action={<div className="flex gap-4"><LegendDot color={ACTUAL_COLOR} label="Actual" /><LegendDot color={FORECAST_COLOR} label="Forecast" dashed /></div>}>
        {/* Grows to the Forecast Summary's height (min 300px); absolute inner box avoids a resize loop. */}
        <div className="relative min-h-[300px] w-full min-w-0 flex-1">
          <div className="absolute inset-0">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trend} margin={{ top: 16, right: 16, bottom: 4, left: -16 }}>
              <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={axisTick} tickLine={false} minTickGap={24} />
              <YAxis allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={tooltipStyle} formatter={(value, name) => [num(Number(value)), name]} />
              {firstForecastLabel && <ReferenceLine x={firstForecastLabel} stroke="#94a3b8" strokeDasharray="2 4" />}
              <Line type="monotone" dataKey="actual" name="Actual bookings" stroke={ACTUAL_COLOR} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: '#fff' }} connectNulls={false} isAnimationActive={false} />
              <Line type="monotone" dataKey="forecast" name="Forecast" stroke={FORECAST_COLOR} strokeWidth={2} strokeDasharray="6 4" dot={{ r: 4, strokeWidth: 2, fill: '#fff' }} connectNulls={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
          </div>
        </div>
      </Panel>

      {/* Spec bms/0024 part 3: the AI Insight box is gone (the AI Insights tab has it); four rows were added. */}
      <Panel title="Forecast Summary">
        <dl className="divide-y divide-slate-100 text-sm">
          <Row label="Total Forecasted Bookings" value={num(demand.totalForecast)} />
          <Row label="Average per Day" value={num(demand.dailyAverage)} />
          <Row label="Busiest Day" value={busiestDay} />
          <Row label={`Previous ${previousDays} Days (Actual)`} value={num(demand.previousPeriod.actual)} />
          <Row label={`vs. Previous ${previousDays} Days`} value={change === null ? 'N/A' : pct(change, true)} />
          <Row label="Usual Daily Average" value={num(demand.demandLevel?.historicalDailyAverage)} />
          <Row label="Most Active Service" value={data.services.mostDemanded ?? 'N/A'} />
          <Row label="Expected Demand Trend" value={trendLabel} />
        </dl>
      </Panel>
    </div>

    <DailySection daily={demand.daily} peaks={peakDates(demand)} start={data.params.forecastStart} end={data.params.forecastEnd}
      progress={bookedProgress(demand.totalForecast, demand.alreadyBooked)} />
  </div>;
}

/**
 * Spec bms/0024: Booking Progress on the left (one column) and the Day-by-Day Forecast on the right
 * (two columns), mirroring the row above. Stacked on narrow screens, Booking Progress first.
 * Without a daily forecast there is nothing to show progress against, so the chart panel's empty
 * state takes the full width.
 */
function DailySection({ daily, peaks, start, end, progress }: { daily: DailyForecastPoint[]; peaks: Set<string>; start: string; end: string; progress: BookedProgress | null }) {
  const rows = dailyRows(daily, peaks);
  const showProgress = progress !== null && rows.length > 0;
  return <div className="grid grid-cols-1 items-stretch gap-5 xl:grid-cols-3">
    {showProgress && <BookingProgressPanel progress={progress} start={start} end={end} />}
    <DailyForecastPanel rows={rows} start={start} end={end} className={showProgress ? 'xl:col-span-2' : 'xl:col-span-3'} />
  </div>;
}

/** Day-by-Day Forecast (spec bms/0024): each day's expected bookings, split into already booked and still expected. */
function DailyForecastPanel({ rows, start, end, className }: { rows: DailyRow[]; start: string; end: string; className: string }) {
  const hasPeak = rows.some((row) => row.peak);
  return <Panel title="Day-by-Day Forecast" className={className}
    subtitle={`Expected bookings for each day, ${formatRange(start, end)}. The blue part is already booked.`}
    action={<div className="flex flex-wrap gap-4">
      <LegendDot color={BOOKED_COLOR} label="Already booked" />
      <LegendDot color={EXPECTED_COLOR} label="Still expected" />
      {hasPeak && <LegendDot color={EXPECTED_PEAK_COLOR} label="Peak day" />}
    </div>}>
    {rows.length === 0
      ? <EmptyState text="No daily forecast: there is no booking history to learn from yet." />
      : <div className={CHART_BOX} role="img" aria-label={dailyAriaLabel(rows)} data-testid="daily-forecast-chart">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 16, right: 16, bottom: 4, left: -16 }} barCategoryGap="20%">
            <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" tick={axisTick} tickLine={false} interval={dayTickInterval(rows.length)} />
            <YAxis allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} />
            <Tooltip cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }} content={<DailyTooltip />} />
            <Bar dataKey="booked" name="Already booked" stackId="day" isAnimationActive={false}>
              {rows.map((row) => <Cell key={row.date} fill={row.peak ? BOOKED_PEAK_COLOR : BOOKED_COLOR} />)}
            </Bar>
            <Bar dataKey="stillExpected" name="Still expected" stackId="day" radius={[3, 3, 0, 0]} isAnimationActive={false}>
              {rows.map((row) => <Cell key={row.date} fill={row.peak ? EXPECTED_PEAK_COLOR : EXPECTED_COLOR} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>}
  </Panel>;
}

/**
 * Booking Progress (spec bms/0024, part 2): how much of the period's forecast is already booked.
 * A big percentage and one bar (the Day-by-Day chart's blue / gold), then the three figures as rows,
 * with the chart's legend colours.
 */
function BookingProgressPanel({ progress, start, end }: { progress: BookedProgress; start: string; end: string }) {
  const allBooked = progress.stillToCome === 0;
  return <Panel title="Booking Progress" subtitle={formatRange(start, end)}>
    <section aria-label="Expected bookings already booked" data-testid="booked-progress" className="flex flex-1 flex-col">
      <p className="flex items-baseline gap-2">
        <span className="text-4xl font-bold leading-none text-[#0b0f4a]">{progress.percent}%</span>
        <span className="text-sm text-slate-600">of expected bookings already booked</span>
      </p>
      <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full" style={{ backgroundColor: EXPECTED_COLOR }}
        role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.booked} aria-valuetext={progress.text}>
        <div className="h-full" style={{ width: `${progress.percent}%`, backgroundColor: BOOKED_COLOR }} />
      </div>
      <dl className="mt-5 divide-y divide-slate-100 text-sm">
        <ProgressRow color={BOOKED_COLOR} label="Already booked" value={String(progress.booked)} />
        <ProgressRow color={EXPECTED_COLOR} label="Still to come" value={allBooked ? '0 · all booked' : `~${progress.stillToCome}`} />
        <ProgressRow label="Expected in this period" value={String(progress.total)} strong />
      </dl>
    </section>
  </Panel>;
}

function ProgressRow({ color, label, value, strong = false }: { color?: string; label: string; value: string; strong?: boolean }) {
  return <div className="flex items-center justify-between gap-3 py-3">
    <dt className="flex items-center gap-2 text-slate-600">
      {color ? <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" /> : <span className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />}
      {label}
    </dt>
    <dd className={strong ? 'font-bold text-[#0b0f4a]' : 'font-semibold text-slate-900'}>{value}</dd>
  </div>;
}

function DailyTooltip({ active, payload }: { active?: boolean; payload?: { payload: DailyRow }[] }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return <div style={tooltipStyle} className="bg-white px-3 py-2">
    <p className="font-semibold text-slate-900">{row.fullLabel}{row.peak ? ' · Peak day' : ''}</p>
    <p>Expected: <strong>{num(row.forecast)}</strong></p>
    <p>Already booked: <strong>{num(row.booked)}</strong></p>
    <p>Still expected: <strong>{num(row.stillExpected)}</strong></p>
  </div>;
}

function Row({ label, value }: { label: string; value: string }) {
  // Value on the left, label on the right. flex-row-reverse keeps <dt> before <dd> for screen readers.
  return <div className="flex flex-row-reverse items-center justify-between gap-3 py-3">
    <dt className="text-right text-slate-600">{label}</dt>
    <dd className="text-left text-slate-900">{value}</dd>
  </div>;
}
