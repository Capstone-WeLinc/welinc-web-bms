import { useState } from 'react';
import type { ScheduleEntry } from '../../../lib/types';
import { Dialog, DialogContent } from '../../ui/Dialog';
import ModalHeader from '../../ui/ModalHeader';
import { toDateKey } from '../ScheduleCalendar';
import { dateOf, periodKeys, periodTitle, type CalendarView } from './calendarLogic';
import { bookingLabel, byTime, statusKey, statusLabel, STATUSES, timeLabel, toneOf, type StatusKey } from './entries';

const focusClass = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/40';
const pillClass = (on: boolean) => `inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium ${focusClass} ${on ? 'border-[#1a1f6e] bg-[#1a1f6e] text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`;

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
      <DialogContent hideCloseButton aria-describedby={undefined} className="flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[720px] flex-col gap-0 overflow-hidden rounded-2xl border-0 bg-white p-0">
        <ModalHeader title="All bookings" subtitle={periodTitle(view, date)} closeLabel="Close all bookings" />
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <div role="group" aria-label="Period" className="flex gap-2">
            {(['day', 'week', 'month'] as const).map(option => (
              <button key={option} type="button" aria-pressed={view === option} onClick={() => setView(option)} className={pillClass(view === option)}>{option[0].toUpperCase() + option.slice(1)}</button>
            ))}
          </div>
          <div role="group" aria-label="Status" className="flex flex-wrap gap-2">
            {STATUSES.map(status => (
              <button key={status.key} type="button" aria-pressed={statuses.has(status.key)} onClick={() => toggle(status.key)} className={pillClass(statuses.has(status.key))}>
                <span aria-hidden="true" className={`h-2 w-2 rounded-full ${status.dot}`} />{status.label}
              </button>
            ))}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          {rows.length === 0 ? <p className="p-8 text-center text-sm text-slate-600">No bookings for this period.</p> : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-[#1a1f6e] text-left text-xs uppercase tracking-wide text-white">
                <tr>{['Date', 'Time', 'Customer', 'Status'].map(heading => <th key={heading} scope="col" className="px-4 py-3 font-semibold">{heading}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {/* The row takes the click; the customer button is the keyboard target. */}
                {rows.map(entry => {
                  const conflicts = getConflicts(entry);
                  return (
                    <tr key={entry.id} onClick={() => onOpen(entry)} className="cursor-pointer hover:bg-slate-50">
                      <td className="whitespace-nowrap px-4 py-3">{dateOf(toDateKey(entry.date)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</td>
                      <td className="whitespace-nowrap px-4 py-3 tabular-nums">{timeLabel(entry)}</td>
                      <td className="px-4 py-3">
                        <button type="button" aria-label={bookingLabel(entry, conflicts)} onClick={event => { event.stopPropagation(); onOpen(entry); }} className={`break-words rounded text-left font-medium text-slate-900 ${focusClass}`}>{entry.client}</button>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${toneOf(entry, conflicts).badge}`}>{conflicts.length ? 'Reassignment required' : statusLabel(entry)}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        <div className="flex justify-end border-t border-slate-200 p-4">
          <button type="button" onClick={onClose} className={`h-10 rounded-lg border border-slate-300 px-5 text-sm font-medium text-slate-700 hover:bg-slate-50 ${focusClass}`}>Close</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
