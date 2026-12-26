import { useState } from 'react';
import type { ScheduleEntry } from '../../../lib/types';
import { Dialog, DialogContent } from '../../ui/Dialog';
import ModalHeader from '../../ui/ModalHeader';
import { toDateKey } from '../ScheduleCalendar';
import { dateOf, periodKeys, periodTitle, type CalendarView } from './calendarLogic';
import { bookingLabel, byTime, statusKey, statusLabel, STATUSES, timeLabel, toneOf, type StatusKey } from './entries';

const focusClass = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/40';
const chipClass = (on: boolean) => `inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold ${focusClass} ${on ? 'border-[#1a1f6e] bg-[#eef0fa] text-[#1a1f6e]' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`;
// The hollow dot of an unselected chip
const HOLLOW: Record<StatusKey, string> = { assigned: 'border-emerald-500', intransit: 'border-slate-400', unassigned: 'border-amber-500', reschedule: 'border-red-500' };
const BADGE: Record<StatusKey, string> = {
  assigned: 'border-blue-400 bg-blue-50 text-blue-700',
  intransit: 'border-slate-400 bg-slate-50 text-slate-600',
  unassigned: 'border-amber-400 bg-amber-50 text-amber-700',
  reschedule: 'border-red-300 bg-red-50 text-red-700',
};

type Props = {
  initialView: CalendarView;
  date: string;
  entries: ScheduleEntry[];
  initialStatuses: Set<StatusKey>;
  getConflicts: (entry: ScheduleEntry) => string[];
  onOpen: (entry: ScheduleEntry) => void;
  onClose: () => void;
};

/** Every booking of the day, week or month, in a table. */
export default function ViewAllDialog({ initialView, date, entries, initialStatuses, getConflicts, onOpen, onClose }: Props) {
  const [view, setView] = useState(initialView);
  const [statuses, setStatuses] = useState(() => new Set(initialStatuses));
  const days = new Set(periodKeys(view, date));
  const rows = entries
    .filter(entry => days.has(toDateKey(entry.date)) && statuses.has(statusKey(entry)))
    .sort((a, b) => toDateKey(a.date).localeCompare(toDateKey(b.date)) || byTime(a, b));

  const toggle = (key: StatusKey) => setStatuses(current => {
    const next = new Set(current);
    if (!next.delete(key)) next.add(key);
    return next;
  });

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent hideCloseButton aria-describedby={undefined} className="flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[700px] flex-col gap-0 overflow-hidden rounded-2xl border-0 bg-white p-0 sm:rounded-2xl">
        <ModalHeader title="All bookings" subtitle={periodTitle(view, date)} closeLabel="Close all bookings" />
        <div className="space-y-3.5 border-b border-slate-200 px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Period" className="inline-flex rounded-xl bg-slate-100 p-[3px]">
              {(['day', 'week', 'month'] as const).map(option => (
                <button key={option} type="button" aria-pressed={view === option} onClick={() => setView(option)} className={`rounded-[10px] px-5 py-1.5 text-[13px] font-semibold ${focusClass} ${view === option ? 'bg-[#1a1f6e] text-white' : 'text-slate-600 hover:text-slate-900'}`}>{option[0].toUpperCase() + option.slice(1)}</button>
              ))}
            </div>
            <p aria-live="polite" className="text-sm text-slate-500"><span className="font-bold text-slate-900">{rows.length}</span> {rows.length === 1 ? 'booking' : 'bookings'}</p>
          </div>
          <div role="group" aria-label="Status" className="flex flex-wrap gap-2">
            {STATUSES.map(status => {
              const on = statuses.has(status.key);
              return (
                <button key={status.key} type="button" aria-pressed={on} onClick={() => toggle(status.key)} className={chipClass(on)}>
                  <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${on ? status.dot : `border-2 ${HOLLOW[status.key]}`}`} />{status.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-auto [scrollbar-color:#cbd5e1_transparent] [scrollbar-width:thin]">
          {rows.length === 0 ? <p className="p-8 text-center text-sm text-slate-600">No bookings for this period.</p> : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 !bg-[#f5f7fa] text-left uppercase shadow-[0_1px_0_#e2e8f0]">
                <tr>{['Date', 'Time', 'Customer', 'Status'].map(heading => <th key={heading} scope="col" className="!h-auto !bg-[#f5f7fa] !px-3 !py-2 !leading-4 !text-[11px] !font-bold !tracking-[0.1em] !text-slate-500 sm:!px-5">{heading}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {/* The row takes the click; the customer button is the keyboard target. */}
                {rows.map(entry => {
                  const conflicts = getConflicts(entry);
                  return (
                    <tr key={entry.id} onClick={() => onOpen(entry)} className="cursor-pointer hover:bg-slate-50">
                      <td className="whitespace-nowrap px-3 py-4 sm:px-5 text-slate-700">{dateOf(toDateKey(entry.date)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</td>
                      <td className="whitespace-nowrap px-3 py-4 sm:px-5 tabular-nums text-slate-500">{timeLabel(entry)}</td>
                      <td className="px-3 py-4 sm:px-5">
                        <button type="button" aria-label={bookingLabel(entry, conflicts)} onClick={event => { event.stopPropagation(); onOpen(entry); }} className={`break-words rounded text-left font-bold text-slate-900 ${focusClass}`}>{entry.client}</button>
                      </td>
                      <td className="px-3 py-3 sm:px-5">
                        <span className={`inline-block w-fit whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide sm:px-4 sm:text-[11px] sm:tracking-[0.1em] ${BADGE[toneOf(entry, conflicts).key]}`}>{conflicts.length ? 'Reassignment required' : statusLabel(entry)}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        <footer className="flex shrink-0 items-center justify-end gap-3 border-t border-slate-200 bg-white px-4 py-3">
          <button type="button" onClick={onClose} className="inline-flex h-10 w-fit items-center whitespace-nowrap rounded-lg border border-slate-300 bg-white px-5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50">Close</button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
