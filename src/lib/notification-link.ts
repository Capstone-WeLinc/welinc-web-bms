/** Spec bms/0021: where clicking a notification goes, naming the record its page should open. */
export function notificationPath(item: { href: string | null; bookingUuid?: string | null; bookingNo?: string | null }) {
  if (!item.href) return null;
  const [path, query = ''] = item.href.split('?');
  const params = new URLSearchParams(query);
  // A pre-trip "needs reschedule" link already names its booking and opens the reschedule dialog
  if (item.bookingUuid && !params.has('rescheduleBookingNo')) {
    params.set('record', item.bookingUuid);
    if (item.bookingNo) params.set('recordNo', item.bookingNo);
  }
  const search = params.toString();
  return search ? `${path}?${search}` : path;
}
