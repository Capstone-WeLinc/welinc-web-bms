import { describe, expect, it } from 'vitest';
import { truckInGarage } from './garage-match';

describe('truckInGarage', () => {
  it('matches the same garage, ignoring case and spaces', () => {
    expect(truckInGarage('Marikina', ' marikina')).toBe(true);
  });
  it('rejects a truck from another garage', () => {
    expect(truckInGarage('Cavite Branch', 'Marikina')).toBe(false);
  });
  it('keeps a truck with no garage in every list', () => {
    expect(truckInGarage(undefined, 'Marikina')).toBe(true);
  });
  it('filters nothing before a garage is chosen', () => {
    expect(truckInGarage('Cavite Branch', '')).toBe(true);
  });
});
