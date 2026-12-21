// Spec bms/0026: where the truck list on Vehicle & Team Availability came from.

/** `offline`: VMMMS couldn't be reached, so the list is BMS's last copy. `updatedAt`: when VMMMS last answered. */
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

/** The page's search and filters; "All" means no filter (spec bms/0032). */
export type AvailabilityFilters = { page: number; pageSize: number; search: string; status: string; garage: string; type: string };

/** One page of the truck list, searched and filtered on the server (spec bms/0032). */
export function availabilityPageUrl(filters: AvailabilityFilters): string {
  const params = new URLSearchParams({ include: 'fleet', page: String(filters.page), pageSize: String(filters.pageSize) });
  if (filters.search) params.set('search', filters.search);
  if (filters.status !== 'All') params.set('status', filters.status);
  if (filters.garage !== 'All') params.set('garage', filters.garage);
  if (filters.type !== 'All') params.set('type', filters.type);
  return `/bms/config/vehicles/availability?${params}`;
}

/**
 * Reads a page answer: the trucks, the fleet source, how many trucks match, the page the server
 * showed (it clamps one past the end), and every garage and type for the filter menus. A plain list
 * from an older backend is read as one page holding everything.
 */
export function readAvailabilityPage<Raw, Row>(
  data: Raw[] | { vehicles?: Raw[]; fleet?: FleetSource; total?: number; page?: number; garages?: string[]; types?: string[]; codingUnchecked?: boolean } | null | undefined,
  normalize: (raw: Raw) => Row,
): { vehicles: Row[]; fleet: FleetSource; total: number; page: number | null; garages: string[]; types: string[]; codingUnchecked?: boolean } {
  const { vehicles, fleet } = readAvailability(data, normalize);
  if (Array.isArray(data) || !data) return { vehicles, fleet, total: vehicles.length, page: null, garages: [], types: [] };
  return {
    vehicles, fleet,
    total: typeof data.total === 'number' ? data.total : vehicles.length,
    page: typeof data.page === 'number' ? data.page : null,
    garages: Array.isArray(data.garages) ? data.garages : [],
    types: Array.isArray(data.types) ? data.types : [],
    ...(data.codingUnchecked ? { codingUnchecked: true } : {}),
  };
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
