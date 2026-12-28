import { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/Dropdown';
import { Dialog, DialogContent } from '../ui/Dialog';
import ModalHeader from '../ui/ModalHeader';
import BookingCard from './calendar/BookingCard';
import { MiniCalendar, StatusCard, TodayCard } from './calendar/Sidebar';
import { MonthGrid, TimeGrid } from './calendar/Grids';
import ViewAllDialog from './calendar/ViewAllDialog';
import { dateOf, keyOf, periodKeys, periodTitle, shiftPeriod, type CalendarView } from './calendar/calendarLogic';
import { byTime, statusKey, STATUSES, type StatusKey } from './calendar/entries';
import type { ScheduleEntry } from '../../lib/types';
import { toDateKey, isPastScheduleTime, PAST_DATE_REASON, FLAGGED_REASON, rescheduleReason, type MaintenanceBlock } from './scheduleRules';


/** "Needs reschedule" for a flagged booking, or an unassigned one whose date or pickup time has passed. */
export function ScheduleStatusBadge({ status, date, time, flagged = false, truckReason, inTransit = false }: { inTransit?: boolean; status: ScheduleEntry['status']; date?: string; time?: string; flagged?: boolean; truckReason?: string }) {
  const isAssigned = status === 'Assigned';
  const needsReschedule = flagged || (status === 'Unassigned' && isPastScheduleTime(date, time));
  // Spec bms/0076: red error, blue assigned, grey not yet assigned
  const tone = needsReschedule ? 'border-red-400 bg-red-50 text-red-700'
    : inTransit ? 'border-slate-400 bg-slate-50 text-slate-600'
    : isAssigned ? 'border-blue-500 bg-blue-50 text-blue-700'
      : 'border-slate-400 bg-slate-50 text-slate-600';
  return (
    <span
      title={flagged ? truckReason ?? FLAGGED_REASON : needsReschedule ? PAST_DATE_REASON : undefined}
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wide ${tone}`}
    >
      {needsReschedule ? 'Needs reschedule' : inTransit ? 'In Transit' : status}
    </span>
  );
}

export function DeliveryTypeBadge({ type }: { type: 'Inhouse' | 'Subcon' }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wide ${type === 'Inhouse' ? 'border-indigo-400 bg-indigo-50 text-indigo-600' : 'border-blue-400 bg-blue-50 text-blue-600'}`}>
      {type === 'Inhouse' ? 'IN HOUSE' : 'SUBCON'}
    </span>
  );
}

export type ScheduleCrew = { truck: string; truckMissing: boolean; driver: string; helpers: string; garage: string };

type Props = {
  schedules: ScheduleEntry[];
  year: number;
  month: number;
  onMonthChange: (year: number, month: number) => void;
  search: string;
  canAssign: boolean;
  getCrew: (entry: ScheduleEntry) => ScheduleCrew;
  getConflicts?: (entry: ScheduleEntry) => string[];
  onView: (entry: ScheduleEntry) => void;
  onAssign: (entry: ScheduleEntry) => void;
  /** Why each flagged booking's truck is unavailable, by booking id. */
  truckReasons?: Record<string, string>;
  /** The note for a booking that needs rescheduling (spec bms/0056). */
  getNote?: (entry: ScheduleEntry) => string | null;
  maintenanceBlocks?: MaintenanceBlock[];
};

const VIEW_LABELS: Record<CalendarView, string> = { month: 'Month', week: 'Week', day: 'Day' };
const controlClass = 'inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-lg border px-4 text-sm font-semibold text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/40';
const arrowClass = 'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#1a1f6e] hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/40';

/** Month, Week and Day calendar with its sidebar and popups (spec bms/0082). Shared by Admin and Operations. */
export default function ScheduleCalendar({ schedules, year, month, onMonthChange, search, canAssign, getCrew, getConflicts = () => [], getNote = rescheduleReason, onView, onAssign, truckReasons = {}, maintenanceBlocks = [] }: Props) {
  const today = keyOf(new Date());
  const [view, setView] = useState<CalendarView>('month');
  const [anchor, setAnchor] = useState(() => {
    const shownMonth = keyOf(new Date(year, month, 1));
    return today.slice(0, 7) === shownMonth.slice(0, 7) ? today : shownMonth;
  });
  const [visible, setVisible] = useState<Set<StatusKey>>(() => new Set(STATUSES.map(status => status.key)));
  const [openId, setOpenId] = useState<string | null>(null);
  const [viewAll, setViewAll] = useState<{ view: CalendarView; date: string } | null>(null);

  const moveTo = (key: string) => {
    setAnchor(key);
    const date = dateOf(key);
    onMonthChange(date.getFullYear(), date.getMonth());
  };

  const term = search.trim().toLowerCase();
  const matched = schedules
    .filter(entry => !term || entry.client.toLowerCase().includes(term) || (entry.bookingNo ?? '').toLowerCase().includes(term))
    .sort(byTime);
  const byDate = new Map<string, ScheduleEntry[]>();
  matched.filter(entry => visible.has(statusKey(entry))).forEach(entry => {
    const key = toDateKey(entry.date);
    byDate.set(key, [...(byDate.get(key) ?? []), entry]);
  });
  const monthDays = new Set(periodKeys('month', anchor));
  const counts: Record<StatusKey, number> = { assigned: 0, intransit: 0, unassigned: 0, reschedule: 0 };
  matched.filter(entry => monthDays.has(toDateKey(entry.date))).forEach(entry => { counts[statusKey(entry)] += 1; });

  const open = schedules.find(entry => entry.id === openId) ?? null;
  const openBooking = (entry: ScheduleEntry) => setOpenId(entry.id);
  const hiddenOnDay = Math.max(0, (byDate.get(anchor)?.length ?? 0) - 2);
  const gridProps = {
    anchor, today, byDate, getConflicts, maintenanceBlocks,
    onOpen: openBooking,
    onMore: (date: string) => setViewAll({ view: 'day', date }),
    onSelectDate: moveTo,
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start">
      <aside className="space-y-4">
        <MiniCalendar anchor={anchor} today={today} highlightWeek={view === 'week'} onSelect={moveTo} />
        <StatusCard counts={counts} visible={visible} onToggle={key => setVisible(current => {
          const next = new Set(current);
          if (!next.delete(key)) next.add(key);
          return next;
        })} />
        <TodayCard entries={byDate.get(today) ?? []} getConflicts={getConflicts} onOpen={openBooking} onViewAll={() => setViewAll({ view, date: anchor })} />
      </aside>

      <section aria-label="Scheduling calendar" className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="mb-4 grid items-center gap-3 xl:grid-cols-[1fr_auto_1fr]">
          <div className="flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" aria-label={`Calendar view: ${VIEW_LABELS[view]}`} className={`${controlClass} border-transparent bg-slate-100 hover:bg-slate-200`}>{VIEW_LABELS[view]}<ChevronDown size={14} aria-hidden="true" /></button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="rounded-xl bg-white">
                {(['month', 'week', 'day'] as const).map(option => (
                  <DropdownMenuItem key={option} onSelect={() => setView(option)} className="rounded-lg px-3 py-2 text-sm text-slate-700">{VIEW_LABELS[option]}</DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button type="button" aria-label={`Previous ${view}`} onClick={() => moveTo(shiftPeriod(view, anchor, -1))} className={arrowClass}><ChevronLeft size={18} aria-hidden="true" /></button>
            <h2 aria-live="polite" className="text-center text-lg font-semibold text-[#1a1f6e]">{periodTitle(view, anchor)}</h2>
            <button type="button" aria-label={`Next ${view}`} onClick={() => moveTo(shiftPeriod(view, anchor, 1))} className={arrowClass}><ChevronRight size={18} aria-hidden="true" /></button>
            {view === 'day' && hiddenOnDay > 0 && (
              <button type="button" onClick={() => setViewAll({ view: 'day', date: anchor })} className="rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-[#1a1f6e] hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/40">
                +{hiddenOnDay} more bookings
              </button>
            )}
          </div>
          <div aria-hidden="true" className="hidden xl:block" />
        </div>

        {view === 'month' ? <MonthGrid {...gridProps} /> : <TimeGrid {...gridProps} view={view} />}
      </section>

      {viewAll && (
        <ViewAllDialog initialView={viewAll.view} date={viewAll.date} entries={matched} initialStatuses={visible} getConflicts={getConflicts} onOpen={openBooking} onClose={() => setViewAll(null)} />
      )}

      {/* Mounted after View all, so it opens on top and View all stays open behind it. */}
      <Dialog open={!!open} onOpenChange={isOpen => { if (!isOpen) setOpenId(null); }}>
        <DialogContent hideCloseButton aria-describedby={undefined} className="flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[480px] flex-col gap-0 overflow-hidden rounded-2xl border-0 bg-white p-0">
          {open && (
            <>
              <ModalHeader title="Booking" subtitle={open.bookingNo || undefined} closeLabel="Close booking" aside={<ScheduleStatusBadge status={open.status} date={open.date} time={open.pickupTime || open.time} flagged={open.bookingStatus === 'Needs Reschedule'} truckReason={truckReasons[open.id]} inTransit={Boolean(open.inTransit)} />} />
              <div className="min-h-0 overflow-y-auto">
                <BookingCard entry={open} crew={getCrew(open)} conflicts={getConflicts(open)} canAssign={canAssign} note={getNote(open)} onView={onView} onAssign={onAssign} />
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
