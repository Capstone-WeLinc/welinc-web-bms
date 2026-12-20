/** Spec bms/0085: pure rules for the Operations view of a post-trip vehicle hold. */
export type PostTripVehicleHold = {
  id: string;
  vehicleId: string;
  tripId: string;
  failedInspectionId: string;
  raisedAt: string;
  failedItems: { itemCode: string; note?: string | null }[];
  /** The latest passing pre-trip inspection that would satisfy this hold, or null. */
  clearingInspectionId: string | null;
};

/** A short, non-identifying reference to show instead of a full ID, e.g. "C5A90FCF". */
export function shortReference(id: string): string {
  return id.replace(/-/g, '').slice(-8).toUpperCase();
}

/** Which vehicle the hold is on, relative to the job order being viewed. */
export function holdVehicleScope(
  hold: Pick<PostTripVehicleHold, 'vehicleId'>,
  vehicles: { assignedVehicleId: string | null; tripVehicleId: string | null },
): 'ASSIGNED' | 'TRIP' | 'OTHER' {
  if (hold.vehicleId === vehicles.assignedVehicleId) return 'ASSIGNED';
  if (hold.vehicleId === vehicles.tripVehicleId) return 'TRIP';
  return 'OTHER';
}

export type ClearState =
  | { canClear: true; passingInspectionId: string }
  | { canClear: false; reason: 'NEEDS_REASON' | 'NEEDS_PASSING_INSPECTION' };

/** Clearing needs the backend-confirmed passing pre-trip inspection and a written reason. */
export function clearState(hold: Pick<PostTripVehicleHold, 'clearingInspectionId'>, reason: string): ClearState {
  if (!hold.clearingInspectionId) return { canClear: false, reason: 'NEEDS_PASSING_INSPECTION' };
  if (!reason.trim()) return { canClear: false, reason: 'NEEDS_REASON' };
  return { canClear: true, passingInspectionId: hold.clearingInspectionId };
}

/** Admin may retry only a FAILED delivery; nobody else may retry. */
export function canRetryHandoff(role: string | undefined, status: string): boolean {
  return role === 'ADMIN' && status === 'FAILED';
}

/** True when there is nothing to show Operations for this job order. */
export function hasNothingToShow(review: { inspection: unknown | null; vehicleHolds: unknown[] }): boolean {
  return review.inspection === null && review.vehicleHolds.length === 0;
}
