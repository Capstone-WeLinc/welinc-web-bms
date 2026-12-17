/** Date and layout rules for the scheduling calendar (spec bms/0082). Dates are "YYYY-MM-DD" keys. */
export type CalendarView = 'month' | 'week' | 'day';

export const HOUR_HEIGHT = 128;

const pad2 = (value: number) => String(value).padStart(2, '0');
export const keyOf = (date: Date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
export const dateOf = (key: string) => {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
};
export const addDays = (key: string, days: number) => {
  const date = dateOf(key);
  date.setDate(date.getDate() + days);
  return keyOf(date);
};
/** Moves by whole months, keeping the day where the month has it (Jan 31 -> Feb 28). */
export const addMonths = (key: string, months: number) => {
  const date = dateOf(key);
  const first = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  first.setDate(Math.min(date.getDate(), last));
  return keyOf(first);
};
export const shiftPeriod = (view: CalendarView, key: string, delta: number) =>
  view === 'month' ? addMonths(key, delta) : addDays(key, delta * (view === 'week' ? 7 : 1));

/** Sunday to Saturday. */
export const weekKeys = (key: string) => {
  const sunday = addDays(key, -dateOf(key).getDay());
  return Array.from({ length: 7 }, (_, index) => addDays(sunday, index));
};
/** Whole weeks covering the month, including the neighbouring months' days. */
export const monthKeys = (key: string) => {
  const date = dateOf(key);
  const first = new Date(date.getFullYear(), date.getMonth(), 1);
  const length = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const start = addDays(keyOf(first), -first.getDay());
  const cells = Math.ceil((first.getDay() + length) / 7) * 7;
  return Array.from({ length: cells }, (_, index) => addDays(start, index));
};
export const periodKeys = (view: CalendarView, key: string) =>
  view === 'day' ? [key] : view === 'week' ? weekKeys(key) : monthKeys(key).filter(day => day.slice(0, 7) === key.slice(0, 7));

const format = (key: string, options: Intl.DateTimeFormatOptions) => dateOf(key).toLocaleDateString('en-US', options);
export const periodTitle = (view: CalendarView, key: string) => {
  if (view === 'month') return format(key, { month: 'long', year: 'numeric' });
  if (view === 'day') return format(key, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const days = weekKeys(key);
  const [from, to] = [days[0], days[6]];
  if (from.slice(0, 4) !== to.slice(0, 4)) {
    const full: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' };
    return `${format(from, full)} – ${format(to, full)}`;
  }
  const end = from.slice(5, 7) === to.slice(5, 7) ? String(dateOf(to).getDate()) : format(to, { month: 'long', day: 'numeric' });
  return `${format(from, { month: 'long', day: 'numeric' })} – ${end}, ${to.slice(0, 4)}`;
};

/** The first and one-past-last hour of the grid: 6 AM to 2 PM, stretched to hold every block. */
export const hourRange = (startMinutes: number[]) => ({
  start: Math.min(6, ...startMinutes.map(minutes => Math.floor(minutes / 60))),
  end: Math.min(24, Math.max(14, ...startMinutes.map(minutes => Math.ceil(minutes / 60) + 1))),
});

/** Two one-hour blocks share the column's width only when their times overlap. */
export const blocksOverlap = (a: number, b: number) => Math.abs(a - b) < 60;
