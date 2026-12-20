import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canRetryHandoff, clearState, hasNothingToShow, holdVehicleScope, shortReference } from '../src/lib/post-trip-hold.ts';

test('shows a short reference instead of a full identifier', () => {
  assert.equal(shortReference('7cbb7e88-019c-49dd-a9d1-551fc7257275'), 'C7257275');
  assert.equal(shortReference('7cbb7e88-019c-49dd-a9d1-551fc7257275').length, 8);
  assert.ok(!shortReference('7cbb7e88-019c-49dd-a9d1-551fc7257275').includes('-'));
});

test('says which vehicle a hold is on', () => {
  const vehicles = { assignedVehicleId: 'a', tripVehicleId: 'b' };
  assert.equal(holdVehicleScope({ vehicleId: 'a' }, vehicles), 'ASSIGNED');
  assert.equal(holdVehicleScope({ vehicleId: 'b' }, vehicles), 'TRIP');
  assert.equal(holdVehicleScope({ vehicleId: 'c' }, vehicles), 'OTHER');
});

test('clearing needs a passing pre-trip inspection and a reason', () => {
  assert.deepEqual(clearState({ clearingInspectionId: null }, 'Tire replaced'), { canClear: false, reason: 'NEEDS_PASSING_INSPECTION' });
  assert.deepEqual(clearState({ clearingInspectionId: 'p1' }, '   '), { canClear: false, reason: 'NEEDS_REASON' });
  assert.deepEqual(clearState({ clearingInspectionId: 'p1' }, ' Tire replaced '), { canClear: true, passingInspectionId: 'p1' });
});

test('only an Admin may retry a failed delivery', () => {
  assert.equal(canRetryHandoff('ADMIN', 'FAILED'), true);
  assert.equal(canRetryHandoff('ADMIN', 'DELIVERED'), false);
  assert.equal(canRetryHandoff('ADMIN', 'BLOCKED'), false);
  assert.equal(canRetryHandoff('OPERATIONS', 'FAILED'), false);
  assert.equal(canRetryHandoff(undefined, 'FAILED'), false);
});

test('hides the section when there is no post-trip inspection and no hold', () => {
  assert.equal(hasNothingToShow({ inspection: null, vehicleHolds: [] }), true);
  assert.equal(hasNothingToShow({ inspection: {}, vehicleHolds: [] }), false);
  assert.equal(hasNothingToShow({ inspection: null, vehicleHolds: [{}] }), false);
});
