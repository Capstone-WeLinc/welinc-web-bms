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
