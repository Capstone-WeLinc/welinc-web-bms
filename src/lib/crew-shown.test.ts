import { describe, expect, it } from 'vitest';
import { crewShown } from './crew-shown';

const onDuty = { status: 'On Duty', availabilityReason: 'Already assigned to another booking at 08:00 on 2026-12-23' };

describe('crewShown', () => {
  it('turns On Duty into Available when the times fit', () => {
    expect(crewShown(onDuty, { status: 'available' })).toEqual({ status: 'Available', reason: '' });
  });
  it('keeps On Duty, with the busy note only, when the times clash', () => {
    expect(crewShown(onDuty, { status: 'blocked', message: 'Busy with BN-1 (pickup 8:00 AM).' })).toEqual({ status: 'On Duty', reason: '' });
  });
  it('keeps On Duty and its reason when the timing could not be checked or is not loaded', () => {
    expect(crewShown(onDuty, { status: 'unverified' }).reason).toContain('Already assigned');
    expect(crewShown(onDuty).status).toBe('On Duty');
  });
  it('leaves Unavailable and On Leave alone', () => {
    expect(crewShown({ status: 'Unavailable', availabilityReason: 'Not marked available on Wednesday' }, { status: 'available' })).toEqual({ status: 'Unavailable', reason: 'Not marked available on Wednesday' });
    expect(crewShown({ status: 'On Leave', availabilityReason: 'Approved leave' }, { status: 'available' }).status).toBe('On Leave');
  });
});
