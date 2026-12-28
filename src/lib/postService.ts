import type { CustomerServiceBooking } from '../pages/customerservice/CsPostService';

/**
 * The server sends the status. A returned submission waits on the Driver; issues remain visible,
 * finalized work is Completed, and other open work is Pending Review.
 */
export function getCustomerServiceStatus(booking: CustomerServiceBooking) {
  if (booking.postServiceStatus === 'Returned') return 'Returned';
  if (booking.issueReported) return 'Issue Reported';
  return booking.postServiceStatus || 'Pending Review';
}
