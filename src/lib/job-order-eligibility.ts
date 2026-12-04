export function eligibleJobOrderRows<T extends { booking?: { status?: string } }>(items: T[]): T[] {
  return items.filter((item) => item.booking?.status !== 'Needs Reschedule');
}
