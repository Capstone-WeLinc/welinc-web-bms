import type { ScheduleEntry } from '../../../lib/types';
import { needsReschedule, parseScheduleTime } from '../ScheduleCalendar';

export type StatusKey = 'assigned' | 'intransit' | 'unassigned' | 'reschedule';

export const STATUSES: Array<{ key: StatusKey; label: string; dot: string; chip: string; badge: string; text: string }> = [
  { key: 'assigned', label: 'Assigned', dot: 'bg-emerald-500', chip: 'border-emerald-500 bg-emerald-50', badge: 'bg-emerald-100 text-emerald-800', text: 'text-emerald-700' },
  { key: 'intransit', label: 'In Transit', dot: 'bg-slate-400', chip: 'border-slate-400 bg-slate-50', badge: 'bg-slate-100 text-slate-700', text: 'text-slate-600' },
  { key: 'unassigned', label: 'Unassigned', dot: 'bg-amber-500', chip: 'border-amber-500 bg-amber-50', badge: 'bg-amber-100 text-amber-800', text: 'text-amber-700' },
  { key: 'reschedule', label: 'Needs reschedule', dot: 'bg-red-500', chip: 'border-red-500 bg-red-50', badge: 'bg-red-100 text-red-800', text: 'text-red-700' },
];
const tone = (key: StatusKey) => STATUSES.find(status => status.key === key)!;
const [ASSIGNED, IN_TRANSIT, UNASSIGNED, RESCHEDULE] = [tone('assigned'), tone('intransit'), tone('unassigned'), tone('reschedule')];

/** A booking whose driver has started the trip is In Transit, ahead of the other statuses (same rule as the list filter). */
export const statusKey = (entry: ScheduleEntry): StatusKey =>
  entry.inTransit ? 'intransit' : needsReschedule(entry) ? 'reschedule' : entry.status === 'Assigned' ? 'assigned' : 'unassigned';

/** Colours of a booking; a crew conflict is shown in red like a reschedule. */
export const toneOf = (entry: ScheduleEntry, conflicts: string[]) =>
  conflicts.length ? RESCHEDULE : entry.inTransit ? IN_TRANSIT : needsReschedule(entry) ? RESCHEDULE : entry.status === 'Assigned' ? ASSIGNED : UNASSIGNED;

export const statusLabel = (entry: ScheduleEntry) => STATUSES.find(status => status.key === statusKey(entry))!.label;
export const startMinutes = (entry: ScheduleEntry) => parseScheduleTime(entry.pickupTime || entry.time)?.minutes;
export const timeLabel = (entry: ScheduleEntry) =>
  parseScheduleTime(entry.pickupTime || entry.time)?.label ?? (entry.pickupTime || entry.time || 'No time set');
export const byTime = (a: ScheduleEntry, b: ScheduleEntry) => (startMinutes(a) ?? Infinity) - (startMinutes(b) ?? Infinity);
export const bookingLabel = (entry: ScheduleEntry, conflicts: string[]) =>
  `${timeLabel(entry)}, ${entry.client}, ${statusLabel(entry)}${conflicts.length ? ', reassignment required' : ''}`;
