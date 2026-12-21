/** Spec bms/0088: a truck VMMMS has no garage for matches any garage; otherwise the garage must be the same. */
export function truckInGarage(truckGarage: string | null | undefined, garage: string | null | undefined) {
  const own = String(truckGarage ?? '').trim().toLowerCase();
  const wanted = String(garage ?? '').trim().toLowerCase();
  return !own || !wanted || own === wanted;
}
