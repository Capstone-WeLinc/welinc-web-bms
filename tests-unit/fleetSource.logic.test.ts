import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FRESH_FLEET, availabilityPageUrl, filterOptions, fleetUpdatedLabel, readAvailability, readAvailabilityPage } from '../src/lib/fleet-source.ts';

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

// Spec bms/0032: one page of trucks, searched and filtered on the server.

test('availabilityPageUrl asks for one page and sends only the filters in use', () => {
  const all = { page: 2, pageSize: 12, search: '', status: 'All', garage: 'All', type: 'All' };
  assert.equal(availabilityPageUrl(all), '/bms/config/vehicles/availability?include=fleet&page=2&pageSize=12');
  assert.equal(
    availabilityPageUrl({ ...all, page: 1, search: 'Elf & co', status: 'Under Repair', garage: 'North', type: '10ft. Closed Van' }),
    '/bms/config/vehicles/availability?include=fleet&page=1&pageSize=12&search=Elf+%26+co&status=Under+Repair&garage=North&type=10ft.+Closed+Van',
  );
});

test('readAvailabilityPage reads the page, the count and the filter menus', () => {
  const fleet = { offline: false, updatedAt: null };
  assert.deepEqual(
    readAvailabilityPage({ vehicles: [{ plate: 'abc 1' }], fleet, total: 30, page: 3, garages: ['North'], types: ['Van'] }, plate),
    { vehicles: ['ABC 1'], fleet, total: 30, page: 3, garages: ['North'], types: ['Van'] },
  );
});

test('readAvailabilityPage reads an older plain list as one page holding everything', () => {
  assert.deepEqual(readAvailabilityPage([{ plate: 'a' }, { plate: 'b' }], plate), { vehicles: ['A', 'B'], fleet: FRESH_FLEET, total: 2, page: null, garages: [], types: [] });
  assert.deepEqual(readAvailabilityPage(null, plate), { vehicles: [], fleet: FRESH_FLEET, total: 0, page: null, garages: [], types: [] });
});
