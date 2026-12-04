import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eligibleJobOrderRows } from '../src/lib/job-order-eligibility.ts';

test('Job Order display excludes bookings that need rescheduling', () => {
  const rows = [
    { id: 'affected', booking: { id: 'booking-1', status: 'Needs Reschedule' } },
    { id: 'assigned', booking: { id: 'booking-2', status: 'Assigned' } },
  ];
  assert.deepEqual(eligibleJobOrderRows(rows).map((row) => row.id), ['assigned']);
});
