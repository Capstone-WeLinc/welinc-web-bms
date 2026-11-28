/**
 * Display rules for the Day-by-Day Forecast chart on the AI Demand Forecast's Demand Forecast tab
 * (spec bms/0024). No imports and no React, so they can be unit-tested with `node --test`
 * (see tests-unit/). The figures come from `demand.daily` in the forecast API response.
 */

export interface DailyForecastPoint { date: string; forecast: number; alreadyBooked: number }

/**
 * One bar per day. The bar's full height is the day's forecast; it is split into the bookings
 * already on the calendar and the part still expected. The API never forecasts a day below what
 * is already booked, but `stillExpected` is clamped at 0 anyway so a bar can never go negative.
 */
export interface DailyRow {
  date: string;
  /** "Dec 6" on the axis. */
  label: string;
  /** "Sat, Dec 6" in the tooltip. */
  fullLabel: string;
  forecast: number;
  booked: number;
  stillExpected: number;
  peak: boolean;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Parses YYYY-MM-DD as a calendar date, so the viewer's timezone can never shift the day. */
function parts(date: string): { month: number; day: number; weekday: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (!match) return null;
  const utc = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return Number.isNaN(utc.getTime()) ? null : { month: utc.getUTCMonth(), day: utc.getUTCDate(), weekday: utc.getUTCDay() };
}

export function dayLabel(date: string, withWeekday = false): string {
  const p = parts(date);
  if (!p) return date;
  return `${withWeekday ? `${WEEKDAYS[p.weekday]}, ` : ''}${MONTHS[p.month]} ${p.day}`;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

/**
 * The day or days to highlight as the peak. When every week looks the same the API names the
 * busiest weekday and all its dates (`peakPattern.dates`); otherwise it names one `peakDay`.
 * A peak of zero bookings is no peak, so nothing is highlighted then.
 */
export function peakDates(demand: {
  peakDay: { date: string; bookings: number } | null;
  peakPattern: { weekday: string; bookings: number; dates: string[] } | null;
}): Set<string> {
  if (demand.peakPattern && demand.peakPattern.bookings > 0 && demand.peakPattern.dates.length) return new Set(demand.peakPattern.dates);
  if (demand.peakDay && demand.peakDay.bookings > 0) return new Set([demand.peakDay.date]);
  return new Set();
}

export function dailyRows(daily: DailyForecastPoint[], peaks: Set<string> = new Set()): DailyRow[] {
  return daily.map((day) => {
    const forecast = Math.max(0, round1(day.forecast));
    const booked = Math.max(0, day.alreadyBooked);
    return {
      date: day.date,
      label: dayLabel(day.date),
      fullLabel: dayLabel(day.date, true),
      forecast,
      booked,
      stillExpected: Math.max(0, round1(forecast - booked)),
      peak: peaks.has(day.date),
    };
  });
}

/**
 * The "already booked" progress line above the chart: how much of the period's forecast is already
 * on the calendar and how much is still to come. `total` is the API's `totalForecast` (a whole
 * number) and `booked` its `alreadyBooked`. The API never forecasts below what is booked, but
 * the figures are clamped anyway so the bar never passes 100% and "still to come" never goes negative.
 * `null` when no bookings are expected at all, so the line is left out.
 */
export interface BookedProgress { booked: number; total: number; stillToCome: number; percent: number; text: string }

export function bookedProgress(total: number, booked: number): BookedProgress | null {
  const safeBooked = Math.max(0, Math.round(booked));
  const safeTotal = Math.max(safeBooked, Math.round(total));
  if (safeTotal <= 0) return null;
  const stillToCome = safeTotal - safeBooked;
  const percent = Math.min(100, Math.round((safeBooked / safeTotal) * 100));
  const plural = (n: number) => (n === 1 ? 'booking' : 'bookings');
  const text = stillToCome === 0
    ? (safeTotal === 1 ? 'The 1 expected booking is already booked' : `All ${safeTotal} expected bookings are already booked`)
    : `${safeBooked} of ${safeTotal} expected ${plural(safeTotal)} already booked (${percent}%) · about ${stillToCome} still to come`;
  return { booked: safeBooked, total: safeTotal, stillToCome, percent, text };
}

/** Recharts tick interval: every day for a week, every 3rd day for a month, weekly beyond that. */
export function dayTickInterval(days: number): number {
  if (days <= 10) return 0;
  if (days <= 31) return 2;
  return 6;
}

/** Screen-reader summary of the chart: the window, the total, what is booked, and the peak. */
export function dailyAriaLabel(rows: DailyRow[]): string {
  if (!rows.length) return 'Day-by-day forecast: no days to show.';
  const total = round1(rows.reduce((sum, row) => sum + row.forecast, 0));
  const booked = rows.reduce((sum, row) => sum + row.booked, 0);
  const peaks = rows.filter((row) => row.peak).map((row) => row.fullLabel);
  return `Bar chart of expected bookings per day, ${rows[0].fullLabel} to ${rows[rows.length - 1].fullLabel}. `
    + `${total} expected in total, ${booked} already booked.`
    + (peaks.length ? ` Peak ${peaks.length === 1 ? 'day' : 'days'}: ${peaks.slice(0, 5).join(', ')}${peaks.length > 5 ? ` and ${peaks.length - 5} more` : ''}.` : '');
}
