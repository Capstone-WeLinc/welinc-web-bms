// Dates as VRMS writes them on its profile page, always in Asia/Manila.
const ZONE = 'Asia/Manila';
const of = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: ZONE, ...options });
const SHORT = of({ month: 'short', day: 'numeric' });
const READABLE = of({ month: 'short', day: 'numeric', year: 'numeric' });
const WEEKDAY = of({ weekday: 'short', month: 'short', day: 'numeric' });
const CLOCK = of({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const YEAR = of({ year: 'numeric' });
const DAY_KEY = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE });

const valid = (value: string | Date) => Number.isFinite(new Date(value).getTime());
export const dayKey = (value: string | Date) => DAY_KEY.format(new Date(value));
export const formatClockTime = (value: string | Date) => (valid(value) ? CLOCK.format(new Date(value)) : '—');
export const formatReadableDate = (value: string | Date) => (valid(value) ? READABLE.format(new Date(value)) : '—');

export function formatShortDate(value: string | Date, now: Date = new Date()) {
  if (!valid(value)) return '—';
  const date = new Date(value);
  return YEAR.format(date) === YEAR.format(now) ? SHORT.format(date) : READABLE.format(date);
}

export function formatDayHeading(value: string | Date, now: Date = new Date()) {
  if (dayKey(value) === dayKey(now)) return 'Today';
  if (dayKey(value) === dayKey(new Date(now.getTime() - 86_400_000))) return 'Yesterday';
  const date = new Date(value);
  return YEAR.format(date) === YEAR.format(now) ? WEEKDAY.format(date) : `${WEEKDAY.format(date)}, ${YEAR.format(date)}`;
}

export const formatDateTime = (value: string | Date) => (valid(value) ? `${formatShortDate(value)} ${formatClockTime(value)}` : '—');

export function formatRelativeTime(value: string | Date, now: Date = new Date()) {
  const minutes = Math.floor((now.getTime() - new Date(value).getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return minutes === 1 ? '1 minute ago' : `${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return days === 1 ? '1 day ago' : `${days} days ago`;
  return formatShortDate(value);
}
