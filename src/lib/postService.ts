import type { CustomerServiceBooking } from '../pages/customerservice/CsPostService';

export function uniqueBookings(rows: CustomerServiceBooking[]) {
  const seen = new Set<string>();
  return rows.filter((booking) => {
    if (/^cancelled?$/i.test(String(booking.status).trim())) return false;
    const key = String(booking.bookingId ?? booking.id);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * The server sends the status. A returned submission waits on the Driver; issues remain visible,
 * finalized work is Completed, and other open work is Pending Review.
 */
export function getCustomerServiceStatus(booking: CustomerServiceBooking) {
  if (booking.postServiceStatus === 'Returned') return 'Returned';
  if (booking.issueReported) return 'Issue Reported';
  return booking.postServiceStatus || 'Pending Review';
}
