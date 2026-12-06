/** Rules for the quantity stepper (spec bms/0065). */

/** A whole number inside min..max. */
export const clampQuantity = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.trunc(n)));

/** The short message for a quantity that sits at the top limit, or was typed past either limit. */
export function limitMessage(value: number, min: number, max: number, typed?: number) {
  if (typed !== undefined && typed > max) return `Maximum is ${max}.`;
  if (typed !== undefined && typed < min) return `Minimum is ${min}.`;
  if (value >= max) return `Maximum is ${max}.`;
  return null;
}
