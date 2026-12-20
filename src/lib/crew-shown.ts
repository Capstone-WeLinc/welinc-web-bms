type Timing = { status: 'available' | 'blocked' | 'unverified'; message?: string };

/**
 * Spec bms/0050: in the Scheduling assign window a driver or helper who already has a booking that day is
 * "On Duty" only when that booking clashes with this one's time. If the times fit, they are Available.
 * Only this window uses it; the Vehicle & Team Availability page keeps its own statuses.
 */
export function crewShown(person: { status?: string; availabilityReason?: string | null }, timing?: Timing) {
  let status = person.status;
  let reason = person.availabilityReason || (status && status !== 'Available' ? status : '');
  if (status === 'On Duty' && timing?.status === 'available') { status = 'Available'; reason = ''; }
  else if (status === 'On Duty' && timing?.status === 'blocked') reason = '';
  return { status, reason };
}
