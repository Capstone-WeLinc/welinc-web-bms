import { keyOf } from './calendar/calendarLogic';
import type { ScheduleEntry } from '../../lib/types';

const localDateKey = keyOf;

export function toDateKey(value: string | null | undefined) {
  if (!value) return '';
  const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '' : localDateKey(parsed);
}

export function formatScheduleAddress(value: string) {
  const seen = new Set<string>();
  return value.split(',').map(part => part.trim()).filter(part => {
    const key = part.toLocaleLowerCase()
      .replace(/\b(?:barangay|brgy\.?)[\s-]*/g, '')
      .replace(/\s+city\b/g, '')
      .replace(/[.\s]+/g, ' ')
      .trim();
    const repeatsPreviousAddressPart = key.length >= 3 && [...seen].some(previous => previous.endsWith(` ${key}`));
    if (!part || seen.has(key) || repeatsPreviousAddressPart) return false;
    seen.add(key);
    return true;
  }).join(', ');
}

// Bookings store times as either "14:00" or "2:00 PM".
export function parseScheduleTime(value?: string) {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i.exec(value?.trim() ?? '');
  if (!match) return null;
  const period = match[3]?.toUpperCase();
  const hour = Number(match[1]);
  const hour24 = period ? (hour % 12) + (period === 'PM' ? 12 : 0) : hour;
  return { minutes: hour24 * 60 + Number(match[2]), label: `${hour24 % 12 || 12}:${match[2]} ${hour24 >= 12 ? 'PM' : 'AM'}` };
}


/** True when a booking's service date is already behind us (Manila calendar). */
export function isPastScheduleDate(date: string | null | undefined) {
  const key = toDateKey(date);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return Boolean(key) && key < today;
}

const MANILA_CLOCK = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

/** The current Manila date ("2026-11-07") and minutes since midnight. */
export function manilaNow(date = new Date()) {
  const parts = Object.fromEntries(MANILA_CLOCK.formatToParts(date).map(part => [part.type, part.value]));
  return { dateKey: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

/**
 * True when a booking's service date is behind us, or it is today and its pickup time has already passed (Manila).
 * A booking with no readable time only counts as past once its date has gone by.
 */
export function isPastScheduleTime(date: string | null | undefined, time?: string | null) {
  const key = toDateKey(date);
  if (!key) return false;
  const now = manilaNow();
  if (key !== now.dateKey) return key < now.dateKey;
  const pickup = parseScheduleTime(time ?? undefined);
  return pickup !== null && pickup.minutes < now.minutes;
}

export const PAST_DATE_REASON = 'Service date or pickup time has passed. CS needs to reschedule this booking first.';
export const PAST_ASSIGNED_REASON = 'Service date has passed and no completion is recorded. Confirm the trip, or ask CS to reschedule.';
export const FLAGGED_REASON = 'Flagged because of its truck. CS needs to reschedule this booking first.';

/**
 * Why Operations can't assign or edit this booking until CS moves it, or null. Spec bms/0060:
 * a flagged booking (truck unavailable) and a passed one are both "Needs reschedule".
 */
export function rescheduleReason(entry: ScheduleEntry) {
  if (entry.bookingStatus === 'Needs Reschedule') return FLAGGED_REASON;
  const key = toDateKey(entry.date);
  if (!key) return null;
  const passed = key < manilaNow().dateKey
    || (entry.status === 'Unassigned' && isPastScheduleTime(entry.date, entry.pickupTime || entry.time));
  if (!passed) return null;
  return entry.status === 'Assigned' ? PAST_ASSIGNED_REASON : PAST_DATE_REASON;
}

/** Spec bms/0060: the badge's rule, shared by the filter, the counts and the calendar colours. */
export function needsReschedule(entry: ScheduleEntry) {
  return entry.bookingStatus === 'Needs Reschedule'
    || (entry.status === 'Unassigned' && isPastScheduleTime(entry.date, entry.pickupTime || entry.time));
}

/** Spec bms/0072: confirmed VMMMS maintenance on a truck. */
export type MaintenanceBlock = { id: string; plateNumber: string; startDate: string; endDate: string; workOrderNumber: string };
export const maintenanceLabel = (block: MaintenanceBlock) => `Maintenance scheduled (VMMMS ${block.workOrderNumber})`;
