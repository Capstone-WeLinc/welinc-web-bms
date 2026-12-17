import assert from 'node:assert/strict';
import test from 'node:test';
import { addMonths, blocksOverlap, hourRange, monthKeys, periodKeys, periodTitle, shiftPeriod, weekKeys } from '../src/components/scheduling/calendar/calendarLogic.ts';

test('a week runs Sunday to Saturday', () => {
  assert.deepEqual([weekKeys('2026-12-16')[0], weekKeys('2026-12-16')[6]], ['2026-12-13', '2026-12-19']);
});

test('a month grid is whole weeks and its period is the month only', () => {
  const cells = monthKeys('2026-12-16');
  assert.equal(cells.length, 35);
  assert.deepEqual([cells[0], cells.at(-1)], ['2026-11-29', '2027-01-02']);
  assert.equal(periodKeys('month', '2026-12-16').length, 31);
});

test('moving by month keeps a valid day', () => {
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28');
  assert.equal(shiftPeriod('week', '2026-12-30', 1), '2027-01-06');
  assert.equal(shiftPeriod('day', '2026-12-31', 1), '2027-01-01');
});

test('week titles cover one month, two months and two years', () => {
  assert.equal(periodTitle('week', '2026-12-16'), 'December 13 – 19, 2026');
  assert.equal(periodTitle('week', '2026-12-01'), 'November 29 – December 5, 2026');
  assert.equal(periodTitle('week', '2026-12-31'), 'Dec 27, 2026 – Jan 2, 2027');
});

test('the hour grid stretches to hold early and late bookings', () => {
  assert.deepEqual(hourRange([]), { start: 6, end: 14 });
  assert.deepEqual(hourRange([5 * 60 + 30, 18 * 60]), { start: 5, end: 19 });
  assert.equal(blocksOverlap(420, 450), true);
  assert.equal(blocksOverlap(420, 480), false);
});
