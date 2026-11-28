import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changeText, comparisonRows, comparisonTotal, forecastText, shareText, TREND_LABELS } from '../src/components/reports/forecast/serviceComparison.logic.ts';

const row = (service: string, forecast: number, previousActual: number, extra: Partial<Parameters<typeof comparisonRows>[0][number]> = {}) => ({
  service, forecast, previousActual, historical: 10, forecastSharePct: 25, changePct: null, trend: 'flat' as const, ...extra,
});

test('forecastText keeps one decimal and a ~ for expected bookings', () => {
  assert.equal(forecastText(18), '~18');
  assert.equal(forecastText(6.54), '~6.5');
  assert.equal(forecastText(0.04), '~0');
  assert.equal(forecastText(0), '0');
});

test('changeText signs the change and uses a dash when there is nothing to compare', () => {
  assert.equal(changeText(50), '+50%');
  assert.equal(changeText(-21.4), '−21%');
  assert.equal(changeText(0.3), '0%');
  assert.equal(changeText(null), '—');
  assert.equal(changeText(Number.POSITIVE_INFINITY), '—');
});

test('shareText never shows a non-zero share as 0%', () => {
  assert.equal(shareText(42.4), '42%');
  assert.equal(shareText(0.4), '<1%');
  assert.equal(shareText(0), '0%');
});

test('comparisonRows puts the busiest forecast first, then the busier previous period, then the name', () => {
  const sorted = comparisonRows([row('Office Pull Out', 8, 8), row('Lipat Bahay', 18, 12), row('Unit to Unit Transfer', 8, 0), row('Corporate Delivery', 11, 14)]);
  assert.deepEqual(sorted.map((r) => r.service), ['Lipat Bahay', 'Corporate Delivery', 'Office Pull Out', 'Unit to Unit Transfer']);
});

test('comparisonRows does not change the rows it is given', () => {
  const input = [row('B', 1, 0), row('A', 2, 0)];
  comparisonRows(input);
  assert.deepEqual(input.map((r) => r.service), ['B', 'A']);
});

test('every API trend has a label', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(TREND_LABELS).map(([key, value]) => [key, value.label])),
    { up: 'Growing', down: 'Declining', flat: 'Steady', new: 'No recent bookings', none: 'No demand' });
});

test('comparisonTotal reads the mapped totals', () => {
  assert.deepEqual(comparisonTotal({ totalForecastMapped: 43, previousMapped: 34, growthPct: 26.5 }), { forecast: 43, previous: 34, change: 26.5 });
});
