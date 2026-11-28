/**
 * Display rules for the Service Comparison table on the AI Demand Forecast's Service Demand tab
 * (spec bms/0024). No imports and no React, so they can be unit-tested with `node --test`
 * (see tests-unit/). The figures come from `services` in the forecast API response.
 */

export type ServiceTrend = 'up' | 'down' | 'flat' | 'new' | 'none';

export interface ServiceRowInput {
  service: string;
  historical: number;
  previousActual: number;
  forecast: number;
  forecastSharePct: number;
  changePct: number | null;
  trend: ServiceTrend;
}

/**
 * The trend as the API decides it. "Growing" / "Declining" need a change of at least 10% and at
 * least one booking over the previous period, so a +8% service reads "Steady".
 */
export const TREND_LABELS: Record<ServiceTrend, { label: string; symbol: string; tone: 'up' | 'down' | 'neutral' | 'new' | 'muted' }> = {
  up: { label: 'Growing', symbol: '▲', tone: 'up' },
  down: { label: 'Declining', symbol: '▼', tone: 'down' },
  flat: { label: 'Steady', symbol: '●', tone: 'neutral' },
  // The API's "new" means no bookings in the previous period, not a newly added service, so it isn't called "New".
  new: { label: 'No recent bookings', symbol: '○', tone: 'new' },
  none: { label: 'No demand', symbol: '–', tone: 'muted' },
};

const oneDecimal = (value: number) => Math.round(value * 10) / 10;
const formatOne = (value: number) => (Number.isInteger(oneDecimal(value)) ? String(oneDecimal(value)) : oneDecimal(value).toFixed(1));

/** "~18" or "~6.5": a forecast is an average, so it keeps one decimal and a "~". */
export const forecastText = (value: number) => (value > 0 ? `~${formatOne(value)}` : '0');

/**
 * "+50%", "−21%" (a real minus sign), "0%". "—" when there is nothing to compare with
 * (no bookings in the previous period).
 */
export function changeText(changePct: number | null): string {
  if (changePct === null || !Number.isFinite(changePct)) return '—';
  const rounded = Math.round(changePct);
  if (rounded === 0) return '0%';
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded)}%`;
}

/** "42%" of the mapped forecast; "<1%" for a sliver, so a non-zero share never reads as 0%. */
export function shareText(sharePct: number): string {
  if (!Number.isFinite(sharePct) || sharePct <= 0) return '0%';
  if (sharePct < 1) return '<1%';
  return `${Math.round(sharePct)}%`;
}

/** The table's rows: busiest forecast first, ties by name, so the order matches the bar chart's story. */
export function comparisonRows(rows: ServiceRowInput[]): ServiceRowInput[] {
  return [...rows].sort((a, b) => b.forecast - a.forecast || b.previousActual - a.previousActual || a.service.localeCompare(b.service));
}

/** The total row across the four main services (bookings with no service type are not in it). */
export function comparisonTotal(services: { totalForecastMapped: number; previousMapped: number; growthPct: number | null }) {
  return { forecast: services.totalForecastMapped, previous: services.previousMapped, change: services.growthPct };
}
