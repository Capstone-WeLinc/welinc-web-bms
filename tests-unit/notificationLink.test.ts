import assert from 'node:assert/strict';
import { test } from 'node:test';
import { notificationPath } from '../src/lib/notification-link.ts';

test('names the booking to open', () => {
  assert.equal(notificationPath({ href: '/admin/booking', bookingUuid: 'u1', bookingNo: 'BN-1' }), '/admin/booking?record=u1&recordNo=BN-1');
});

test('keeps what the link already carries', () => {
  assert.equal(notificationPath({ href: '/admin/approvals?type=crew&id=r1' }), '/admin/approvals?type=crew&id=r1');
  assert.equal(notificationPath({ href: '/cs/bookings?rescheduleBookingNo=BN-1', bookingUuid: 'u1' }), '/cs/bookings?rescheduleBookingNo=BN-1');
});

test('a notification with no link goes nowhere', () => {
  assert.equal(notificationPath({ href: null, bookingUuid: 'u1' }), null);
});
