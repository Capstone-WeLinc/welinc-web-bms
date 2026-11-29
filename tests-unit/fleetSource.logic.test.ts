import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FRESH_FLEET, filterOptions, fleetUpdatedLabel, readAvailability } from '../src/lib/fleet-source.ts';

// Spec bms/0026: the availability page's fleet source, the offline label and the filter options.

const plate = (raw: { plate: string }) => raw.plate.toUpperCase();

test('readAvailability reads the list and the fleet source from ?include=fleet', () => {
  const fleet = { offline: true, updatedAt: '2026-11-21T01:40:00.000Z' };
  assert.deepEqual(readAvailability({ vehicles: [{ plate: 'abc 123' }], fleet }, plate), { vehicles: ['ABC 123'], fleet });
});

test('readAvailability treats a plain list from an older backend as fresh', () => {
  assert.deepEqual(readAvailability([{ plate: 'xyz 9' }], plate), { vehicles: ['XYZ 9'], fleet: FRESH_FLEET });
});

test('readAvailability copes with an empty answer', () => {
  assert.deepEqual(readAvailability(null, plate), { vehicles: [], fleet: FRESH_FLEET });
  assert.deepEqual(readAvailability({}, plate), { vehicles: [], fleet: FRESH_FLEET });
});

test('fleetUpdatedLabel shows Manila time like "Nov 21, 9:40 AM"', () => {
  assert.equal(fleetUpdatedLabel('2026-11-21T01:40:00.000Z'), 'Nov 21, 9:40 AM');
  // 5 PM UTC is 1 AM the next day in Manila
  assert.equal(fleetUpdatedLabel('2026-11-21T17:05:00.000Z'), 'Nov 22, 1:05 AM');
  assert.equal(fleetUpdatedLabel(null), '');
  assert.equal(fleetUpdatedLabel('not a date'), '');
});

test('filterOptions lists each garage or truck type once, sorted, after "All"', () => {
  assert.deepEqual(filterOptions(['Valenzuela', 'Bulacan', 'Valenzuela', ' Bulacan ', '', null, undefined]), ['All', 'Bulacan', 'Valenzuela']);
  assert.deepEqual(filterOptions([]), ['All']);
});
