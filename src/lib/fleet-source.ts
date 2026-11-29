// Spec bms/0026: where the truck list on Vehicle & Team Availability came from.

/** `offline`: VMMS couldn't be reached, so the list is BMS's last copy. `updatedAt`: when VMMS last answered. */
export type FleetSource = { offline: boolean; updatedAt: string | null };

export const FRESH_FLEET: FleetSource = { offline: false, updatedAt: null };

/**
 * Reads the availability answer: `{ vehicles, fleet }` from `?include=fleet`, or a plain list from a
 * backend that doesn't send the fleet source yet (then the list counts as fresh).
 */
export function readAvailability<Raw, Row>(
  data: Raw[] | { vehicles?: Raw[]; fleet?: FleetSource } | null | undefined,
  normalize: (raw: Raw) => Row,
): { vehicles: Row[]; fleet: FleetSource } {
  if (Array.isArray(data)) return { vehicles: data.map(normalize), fleet: FRESH_FLEET };
  return { vehicles: (data?.vehicles ?? []).map(normalize), fleet: data?.fleet ?? FRESH_FLEET };
}

/** "Nov 21, 9:40 AM", in Manila time; empty for no time or a bad one. */
export function fleetUpdatedLabel(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-US', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** The distinct, sorted values for a filter dropdown, with "All" first; blanks are left out. */
export function filterOptions(values: Array<string | null | undefined>): string[] {
  const distinct = new Set(values.map(value => (value || '').trim()).filter(Boolean));
  return ['All', ...Array.from(distinct).sort((a, b) => a.localeCompare(b))];
}
