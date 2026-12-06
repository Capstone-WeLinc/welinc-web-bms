/** Spec bms/0064: how many of today's jobs the Admin and Ops dashboards list before "View all". */
export const VISIBLE_TODAYS_JOBS = 10;

/**
 * The jobs to list, from today's jobs already in pickup order: a window of `max` that starts at the
 * first job whose pickup time has not passed. If fewer than `max` are still to come, it starts
 * earlier, so the list is full and still ends with the last job of the day.
 */
export function jobsToShow<T>(sorted: readonly T[], isPast: (job: T) => boolean, max = VISIBLE_TODAYS_JOBS): T[] {
  if (sorted.length <= max) return [...sorted];
  const firstToCome = sorted.findIndex((job) => !isPast(job));
  const last = sorted.length - max;
  const start = firstToCome === -1 ? last : Math.min(firstToCome, last);
  return sorted.slice(start, start + max);
}

/** Spec bms/0064: how many out of service trucks the Operations dashboard lists before "View all". */
export const VISIBLE_OUT_OF_SERVICE = 5;

/** The trucks to list: the ones due back soonest first, a truck with no return date last. */
export function trucksToShow<T extends { expectedBackAt?: string | null }>(trucks: readonly T[], max = VISIBLE_OUT_OF_SERVICE): T[] {
  const time = (truck: T) => {
    const parsed = truck.expectedBackAt ? Date.parse(String(truck.expectedBackAt)) : NaN;
    return Number.isNaN(parsed) ? Infinity : parsed;
  };
  return [...trucks].sort((a, b) => {
    const [x, y] = [time(a), time(b)];
    return x === y ? 0 : x < y ? -1 : 1;
  }).slice(0, max);
}
