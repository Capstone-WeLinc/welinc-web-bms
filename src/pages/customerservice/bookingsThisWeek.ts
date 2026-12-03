export type WeekBookings = {
  from: string;
  to: string;
  counts: { date: string; count: number }[];
};

export type WeekBookingPoint = { date: string; day: string; count: number };

const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

function addDays(date: string, days: number) {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Fill missing dates with zeroes so the chart always shows the full Monday-to-Sunday week. */
export function weekBookingPoints(week: WeekBookings): WeekBookingPoint[] {
  const counts = new Map(week.counts.map(item => [item.date.slice(0, 10), item.count]));
  return WEEKDAYS.map((day, index) => {
    const date = week.from ? addDays(week.from, index) : '';
    return { date, day, count: counts.get(date) ?? 0 };
  });
}

/** Choose readable whole-number ticks, with a 0-to-10 scale for quiet or empty weeks. */
export function weekBookingAxis(maxValue: number) {
  const target = Math.max(10, maxValue);
  const rawStep = target / 5;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const normalized = rawStep / magnitude;
  const step = (normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10) * magnitude;
  const max = Math.ceil(target / step) * step;
  return { max, ticks: Array.from({ length: Math.round(max / step) }, (_, index) => (index + 1) * step) };
}
