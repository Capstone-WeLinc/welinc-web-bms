import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ScheduleEntry } from '../../../lib/types';
import { addMonths, dateOf, monthKeys, periodTitle, weekKeys } from './calendarLogic';
import { bookingLabel, STATUSES, timeLabel, toneOf, type StatusKey } from './entries';

const cardClass = 'rounded-2xl border border-slate-200 bg-white p-4';
const headingClass = 'text-base font-semibold text-[#1a1f6e]';
const focusClass = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/40';
const MAX_TODAY = 10;

export function MiniCalendar({ anchor, today, highlightWeek, onSelect }: { anchor: string; today: string; highlightWeek: boolean; onSelect: (key: string) => void }) {
  const week = new Set(highlightWeek ? weekKeys(anchor) : []);
  return (
    <div className={cardClass}>
      <div className="mb-2 flex items-center justify-between">
        <h3 className={headingClass}>{periodTitle('month', anchor)}</h3>
        <div className="flex">
          <button type="button" aria-label="Show previous month" onClick={() => onSelect(addMonths(anchor, -1))} className={`rounded-md p-1.5 hover:bg-slate-100 ${focusClass}`}><ChevronLeft size={16} aria-hidden="true" /></button>
          <button type="button" aria-label="Show next month" onClick={() => onSelect(addMonths(anchor, 1))} className={`rounded-md p-1.5 hover:bg-slate-100 ${focusClass}`}><ChevronRight size={16} aria-hidden="true" /></button>
        </div>
      </div>
      <div aria-hidden="true" className="grid grid-cols-7 text-center text-xs text-slate-500">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => <span key={day} className="py-1">{day}</span>)}
      </div>
      <div className="grid grid-cols-7 text-center text-sm">
        {monthKeys(anchor).map(key => {
          const tone = key === today ? 'bg-[#1a1f6e] font-semibold text-white'
            : key === anchor ? 'font-semibold text-[#1a1f6e] ring-1 ring-inset ring-[#1a1f6e]'
              : `${week.has(key) ? 'bg-[#eef0fb]' : 'hover:bg-slate-100'} ${key.slice(0, 7) === anchor.slice(0, 7) ? 'text-slate-800' : 'text-slate-400'}`;
          return (
            <button key={key} type="button" aria-label={periodTitle('day', key)} aria-pressed={key === anchor} aria-current={key === today ? 'date' : undefined} onClick={() => onSelect(key)} className={`h-9 rounded-lg tabular-nums ${focusClass} ${tone}`}>
              {dateOf(key).getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function StatusCard({ counts, visible, onToggle }: { counts: Record<StatusKey, number>; visible: Set<StatusKey>; onToggle: (key: StatusKey) => void }) {
  return (
    <fieldset className={cardClass}>
      <legend className="sr-only">Show bookings by status</legend>
      <h3 aria-hidden="true" className={`mb-2 ${headingClass}`}>Status</h3>
      {STATUSES.map(status => (
        <label key={status.key} className="flex cursor-pointer items-center gap-3 py-2 text-sm text-slate-800">
          <input type="checkbox" checked={visible.has(status.key)} onChange={() => onToggle(status.key)} className="h-4 w-4 accent-[#1a1f6e]" />
          <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${status.dot}`} />
          <span className="flex-1">{status.label}</span>
          <span className="tabular-nums text-slate-600">{counts[status.key]}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function TodayCard({ entries, getConflicts, onOpen, onViewAll }: { entries: ScheduleEntry[]; getConflicts: (entry: ScheduleEntry) => string[]; onOpen: (entry: ScheduleEntry) => void; onViewAll: () => void }) {
  return (
    <div className={cardClass}>
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-1">
        <h3 className={headingClass}>Today’s bookings</h3>
        <span className="text-xs text-slate-500">Showing {Math.min(MAX_TODAY, entries.length)} of {entries.length}</span>
      </div>
      {entries.length === 0 ? <p className="py-3 text-sm text-slate-600">No bookings today.</p> : (
        <ul className="divide-y divide-slate-100">
          {entries.slice(0, MAX_TODAY).map(entry => {
            const conflicts = getConflicts(entry);
            return (
              <li key={entry.id}>
                <button type="button" onClick={() => onOpen(entry)} aria-label={bookingLabel(entry, conflicts)} title={entry.client} className={`flex w-full items-center gap-2 py-2.5 text-left hover:bg-slate-50 ${focusClass}`}>
                  <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${toneOf(entry, conflicts).dot}`} />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">{entry.client}</span>
                  <span className="shrink-0 text-xs tabular-nums text-slate-500">{timeLabel(entry)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" onClick={onViewAll} className={`mt-3 h-11 w-full rounded-lg border border-[#1a1f6e] text-sm font-semibold text-[#1a1f6e] hover:bg-slate-50 ${focusClass}`}>View all</button>
    </div>
  );
}
