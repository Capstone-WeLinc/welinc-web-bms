import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarDate, capacityLevel, capacityRows, cellText, labelEvery, weekdayLetter } from '../src/components/reports/forecast/capacityCalendar.logic.ts';

test('capacityLevel rates a day from what is needed against what is usable', () => {
  assert.equal(capacityLevel(0, 5), 'none');
  assert.equal(capacityLevel(0, 0), 'none');
  assert.equal(capacityLevel(2, 6), 'ok');      // 33%
  assert.equal(capacityLevel(7, 10), 'tight');  // exactly 70%
  assert.equal(capacityLevel(6, 6), 'tight');   // 100% is tight, not short
  assert.equal(capacityLevel(7, 6), 'short');
  assert.equal(capacityLevel(1, 0), 'short');   // needed but none usable
});

test('dates are read as calendar dates', () => {
  assert.equal(calendarDate('2026-12-06'), 'Dec 6');
  assert.equal(calendarDate('2026-12-06', true), 'Sun, Dec 6');
  assert.equal(weekdayLetter('2026-12-07'), 'M');
});

test('cellText says what is needed, what is available and the gap', () => {
  assert.equal(cellText('trucks', '2026-12-05', 5, 4, 'short'), 'Trucks, Sat, Dec 5: 5 needed, 4 available (short by 1 truck)');
  assert.equal(cellText('helpers', '2026-12-05', 6, 3, 'short'), 'Helpers, Sat, Dec 5: 6 needed, 3 available (short by 3 helpers)');
  assert.equal(cellText('drivers', '2026-12-05', 2, 8, 'ok'), 'Drivers, Sat, Dec 5: 2 needed, 8 available (25% used)');
  assert.equal(cellText('drivers', '2026-12-05', 0, 8, 'none'), 'Drivers, Sat, Dec 5: none needed');
});

test('capacityRows builds a row per resource with counts and a summary', () => {
  const rows = capacityRows([
    { date: '2026-12-01', required: { trucks: 2, drivers: 2, helpers: 4 }, usable: { trucks: 6, drivers: 12, helpers: 4 } },
    { date: '2026-12-02', required: { trucks: 5, drivers: 0, helpers: 6 }, usable: { trucks: 6, drivers: 12, helpers: 4 } },
  ])!;
  assert.deepEqual(rows.map((r) => [r.key, r.cells.map((c) => c.level), r.summary]), [
    ['trucks', ['ok', 'tight'], '1 tight'],
    ['drivers', ['ok', 'none'], 'All OK'],
    ['helpers', ['tight', 'short'], '1 short · 1 tight'],
  ]);
  assert.equal(rows[0].cells[1].pct, 83);
});

test('capacityRows is null when availability is unknown', () => {
  assert.equal(capacityRows([{ date: '2026-12-01', required: { trucks: 1, drivers: 1, helpers: 1 }, usable: null }]), null);
  assert.equal(capacityRows([]), null);
});

test('labelEvery thins date labels as the period grows', () => {
  assert.equal(labelEvery(7), 1);
  assert.equal(labelEvery(30), 3);
  assert.equal(labelEvery(90), 7);
});
