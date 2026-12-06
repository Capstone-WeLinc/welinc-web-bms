import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clampQuantity, limitMessage } from '../src/lib/quantity.ts';

test('a quantity is clamped to 1..50 and made whole', () => {
  assert.equal(clampQuantity(0, 1, 50), 1);
  assert.equal(clampQuantity(-5, 1, 50), 1);
  assert.equal(clampQuantity(51, 1, 50), 50);
  assert.equal(clampQuantity(999, 1, 50), 50);
  assert.equal(clampQuantity(7.9, 1, 50), 7);
  assert.equal(clampQuantity(1, 1, 50), 1);
  assert.equal(clampQuantity(50, 1, 50), 50);
});

test('the message shows at the top limit and when a typed number was pushed back', () => {
  assert.equal(limitMessage(50, 1, 50), 'Maximum is 50.');
  assert.equal(limitMessage(50, 1, 50, 120), 'Maximum is 50.');
  assert.equal(limitMessage(1, 1, 50, 0), 'Minimum is 1.');
});

test('there is no message in between, or at the default of 1', () => {
  assert.equal(limitMessage(1, 1, 50), null);
  assert.equal(limitMessage(3, 1, 50), null);
});
