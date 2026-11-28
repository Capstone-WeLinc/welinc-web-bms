/**
 * Display rules for the Capacity Calendar on the AI Demand Forecast's Resource Planning tab
 * (spec bms/0024). No imports and no React, so they can be unit-tested with `node --test`
 * (see tests-unit/). The figures come from `resources.daily` in the forecast API response:
 * for each day, the trucks, drivers and helpers needed and how many are usable that day.
 */

export type ResourceKey = 'trucks' | 'drivers' | 'helpers';
export type CapacityLevel = 'none' | 'ok' | 'tight' | 'short';

/** At or above this share of what's usable, a day is "tight". */
export const TIGHT_FROM_PCT = 70;

export const LEVEL_LABELS: Record<CapacityLevel, string> = {
  none: 'No demand',
  ok: 'OK',
  tight: 'Tight',
  short: 'Short',
};

/**
 * How full a day is for one resource.
 * - nothing needed → "none";
 * - more needed than usable (including none usable) → "short";
 * - 70% to 100% of what's usable → "tight";
 * - under 70% → "ok".
 */
export function capacityLevel(required: number, usable: number): CapacityLevel {
  if (required <= 0) return 'none';
  if (usable <= 0 || required > usable) return 'short';
  return (required / usable) * 100 >= TIGHT_FROM_PCT ? 'tight' : 'ok';
}

export interface CapacityCell { date: string; required: number; usable: number; level: CapacityLevel; pct: number | null; text: string }
export interface CapacityRow { key: ResourceKey; label: string; cells: CapacityCell[]; short: number; tight: number; summary: string }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function dateParts(date: string): { month: number; day: number; weekday: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (!match) return null;
  const utc = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return Number.isNaN(utc.getTime()) ? null : { month: utc.getUTCMonth(), day: utc.getUTCDate(), weekday: utc.getUTCDay() };
}

/** "Dec 6" / "Sat, Dec 6", reading YYYY-MM-DD as a calendar date so the timezone can't shift it. */
export function calendarDate(date: string, withWeekday = false): string {
  const p = dateParts(date);
  if (!p) return date;
  return `${withWeekday ? `${WEEKDAYS[p.weekday]}, ` : ''}${MONTHS[p.month]} ${p.day}`;
}

/** One-letter weekday for the header ("M", "T", …). */
export function weekdayLetter(date: string): string {
  const p = dateParts(date);
  return p ? WEEKDAYS[p.weekday][0] : '';
}

const SINGULAR: Record<ResourceKey, string> = { trucks: 'truck', drivers: 'driver', helpers: 'helper' };
const LABELS: Record<ResourceKey, string> = { trucks: 'Trucks', drivers: 'Drivers', helpers: 'Helpers' };

/** "Trucks, Sat, Dec 6: 5 needed, 4 available (short by 1)". Used for the hover text and screen readers. */
export function cellText(key: ResourceKey, date: string, required: number, usable: number, level: CapacityLevel): string {
  const head = `${LABELS[key]}, ${calendarDate(date, true)}`;
  if (level === 'none') return `${head}: none needed`;
  const pct = usable > 0 ? ` (${Math.round((required / usable) * 100)}% used)` : '';
  const gap = level === 'short' ? ` (short by ${required - usable} ${required - usable === 1 ? SINGULAR[key] : LABELS[key].toLowerCase()})` : pct;
  return `${head}: ${required} needed, ${usable} available${gap}`;
}

/**
 * One row per resource, one cell per day. `null` when availability is unknown for the period
 * (no `usable` figures), because days can't be rated without them.
 */
export function capacityRows(daily: { date: string; required: Record<ResourceKey, number> | null; usable: Record<ResourceKey, number> | null }[]): CapacityRow[] | null {
  const rated = daily.filter((day) => day.required && day.usable);
  if (!rated.length) return null;
  return (['trucks', 'drivers', 'helpers'] as ResourceKey[]).map((key) => {
    const cells = rated.map((day) => {
      const required = day.required![key];
      const usable = day.usable![key];
      const level = capacityLevel(required, usable);
      return { date: day.date, required, usable, level, pct: usable > 0 ? Math.round((required / usable) * 100) : null, text: cellText(key, day.date, required, usable, level) };
    });
    const short = cells.filter((cell) => cell.level === 'short').length;
    const tight = cells.filter((cell) => cell.level === 'tight').length;
    const parts = [short ? `${short} short` : '', tight ? `${tight} tight` : ''].filter(Boolean);
    return { key, label: LABELS[key], cells, short, tight, summary: parts.length ? parts.join(' · ') : 'All OK' };
  });
}

/** Which date columns get a label: every day up to 10 days, every 3rd up to a month, weekly beyond. */
export function labelEvery(days: number): number {
  if (days <= 10) return 1;
  if (days <= 31) return 3;
  return 7;
}
