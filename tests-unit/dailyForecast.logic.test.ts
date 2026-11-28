import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookedProgress, dailyAriaLabel, dailyRows, dayLabel, dayTickInterval, peakDates } from '../src/components/reports/forecast/dailyForecast.logic.ts';

test('bookedProgress says how much of the forecast is booked and what is still to come', () => {
  assert.deepEqual(bookedProgress(46, 14), {
    booked: 14, total: 46, stillToCome: 32, percent: 30,
    text: '14 of 46 expected bookings already booked (30%) · about 32 still to come',
  });
  assert.equal(bookedProgress(5, 0)?.text, '0 of 5 expected bookings already booked (0%) · about 5 still to come');
  assert.equal(bookedProgress(3, 3)?.text, 'All 3 expected bookings are already booked');
  assert.equal(bookedProgress(1, 1)?.text, 'The 1 expected booking is already booked');
  assert.equal(bookedProgress(1, 0)?.text, '0 of 1 expected booking already booked (0%) · about 1 still to come');
});

test('bookedProgress never passes 100% and is left out when nothing is expected', () => {
  const over = bookedProgress(4, 6);
  assert.equal(over?.percent, 100);
  assert.equal(over?.stillToCome, 0);
  assert.equal(over?.total, 6);
  assert.equal(bookedProgress(0, 0), null);
});

test('dayLabel reads the calendar date, never the timezone', () => {
  assert.equal(dayLabel('2026-12-06'), 'Dec 6');
  assert.equal(dayLabel('2026-12-06', true), 'Sun, Dec 6');
  assert.equal(dayLabel('2027-01-01', true), 'Fri, Jan 1');
  assert.equal(dayLabel('not a date'), 'not a date');
});

test('dailyRows splits each day into booked and still expected', () => {
  const rows = dailyRows([
    { date: '2026-12-01', forecast: 3.24, alreadyBooked: 2 },
    { date: '2026-12-02', forecast: 1.5, alreadyBooked: 0 },
    { date: '2026-12-03', forecast: 2, alreadyBooked: 2 },
  ], new Set(['2026-12-02']));
  assert.deepEqual(rows.map((row) => [row.forecast, row.booked, row.stillExpected, row.peak]), [
    [3.2, 2, 1.2, false],
    [1.5, 0, 1.5, true],
    [2, 2, 0, false],
  ]);
  assert.equal(rows[0].label, 'Dec 1');
  assert.equal(rows[0].fullLabel, 'Tue, Dec 1');
});

test('dailyRows never draws a negative part', () => {
  const [row] = dailyRows([{ date: '2026-12-01', forecast: 1, alreadyBooked: 3 }]);
  assert.equal(row.stillExpected, 0);
  assert.equal(row.booked, 3);
});

test('peakDates prefers the weekday pattern, then the single peak day, and skips a zero peak', () => {
  assert.deepEqual([...peakDates({ peakDay: { date: '2026-12-05', bookings: 4 }, peakPattern: { weekday: 'Saturday', bookings: 4, dates: ['2026-12-05', '2026-12-12'] } })], ['2026-12-05', '2026-12-12']);
  assert.deepEqual([...peakDates({ peakDay: { date: '2026-12-05', bookings: 4 }, peakPattern: null })], ['2026-12-05']);
  assert.equal(peakDates({ peakDay: { date: '2026-12-05', bookings: 0 }, peakPattern: null }).size, 0);
  assert.equal(peakDates({ peakDay: null, peakPattern: null }).size, 0);
});

test('dayTickInterval labels fewer days as the window grows', () => {
  assert.equal(dayTickInterval(7), 0);
  assert.equal(dayTickInterval(30), 2);
  assert.equal(dayTickInterval(90), 6);
});

test('dailyAriaLabel summarises the window, totals and peaks', () => {
  const rows = dailyRows([
    { date: '2026-12-01', forecast: 2.5, alreadyBooked: 1 },
    { date: '2026-12-02', forecast: 4, alreadyBooked: 2 },
  ], new Set(['2026-12-02']));
  assert.equal(dailyAriaLabel(rows), 'Bar chart of expected bookings per day, Tue, Dec 1 to Wed, Dec 2. 6.5 expected in total, 3 already booked. Peak day: Wed, Dec 2.');
  assert.equal(dailyAriaLabel([]), 'Day-by-day forecast: no days to show.');
});
