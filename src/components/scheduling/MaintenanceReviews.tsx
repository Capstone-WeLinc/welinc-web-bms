import { useCallback, useEffect, useState } from 'react';
import { Calendar, ChevronDown, ChevronUp, Wrench } from 'lucide-react';
import { api } from '../../lib/api';
import { toast } from '../../lib/toast';
import { useApp } from '../../contexts/AppContext';
import { Dialog, DialogContent } from '../ui/Dialog';
import ModalHeader from '../ui/ModalHeader';

/** Spec bms/0072: VMMMS maintenance to acknowledge or resolve. The truck is already blocked on these dates. */
type Trip = { bookingUuid: string; bookingNo: string | null; client: string | null; serviceDate: string | null; status: 'Open' | 'Waiting for Customer Support' | 'Resolved' };
type Review = { id: string; plateNumber: string; startDate: string; endDate: string; workOrderNumber: string; acknowledged: boolean; acknowledgedAt: string | null; trips: Trip[] };
type Feed = { stale: boolean; lastReadAt: string | null };

const TRIP_TONE: Record<Trip['status'], string> = {
  Open: 'border-red-300 bg-red-50 text-red-700',
  'Waiting for Customer Support': 'border-purple-300 bg-purple-50 text-purple-700',
  Resolved: 'border-emerald-300 bg-emerald-50 text-emerald-700',
};

const when = (value: string) => new Date(value).toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' });

// Service dates are plain YYYY-MM-DD days, so they are read and shown in UTC to keep the same day
const day = (value: string, options: Intl.DateTimeFormatOptions) => new Date(`${value}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...options });
const shortDay: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
const fullDay: Intl.DateTimeFormatOptions = { ...shortDay, year: 'numeric' };
const range = (start: string, end: string) => (start === end ? day(start, fullDay) : `${day(start, start.slice(0, 4) === end.slice(0, 4) ? shortDay : fullDay)} – ${day(end, fullDay)}`);
const dayCount = (start: string, end: string) => {
  const count = Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;
  return `${count} ${count === 1 ? 'day' : 'days'}`;
};

export default function MaintenanceReviews({ onDecided }: { onDecided: () => void }) {
  const { user } = useApp();
  const [items, setItems] = useState<Review[]>([]);
  const [feed, setFeed] = useState<Feed | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const load = useCallback(() => {
    api.get<{ items: Review[]; feed?: Feed }>('/scheduling/maintenance-reviews')
      .then(({ data }) => { setItems(data?.items ?? []); setFeed(data?.feed ?? null); })
      .catch(() => setItems([]));
  }, []);
  // Trips are resolved elsewhere on this page, so the list is read again every half minute
  useEffect(() => {
    load();
    const timer = window.setInterval(load, 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const acknowledge = async (item: Review) => {
    setBusy(true);
    try {
      await api.post(`/scheduling/maintenance-reviews/${item.id}/acknowledge`, {});
      toast.success('Acknowledged');
      onDecided();
    } catch {
      toast.error('That did not save. The schedule may have changed.');
    } finally {
      setBusy(false);
      setConfirmingId(null);
      load();
    }
  };

  // Acknowledged schedules leave the banner
  const pending = items.filter((item) => !item.acknowledged);
  if (!pending.length && !feed?.stale) return null;

  // Read from the list by id, so a refresh while the dialog is open updates what it shows
  const confirming = items.find((item) => item.id === confirmingId && !item.acknowledged);
  const affected = confirming?.trips.filter((trip) => trip.status !== 'Resolved') ?? [];
  const dates = (item: Review) => (item.startDate === item.endDate ? item.startDate : `${item.startDate} to ${item.endDate}`);

  return (
    <section aria-label="Maintenance to review" className="rounded-xl border border-amber-200 bg-amber-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Wrench aria-hidden="true" className="size-4" /> Maintenance to review ({pending.length})
          </h2>
          <p className="mt-1 text-xs text-slate-600">These trucks cannot be assigned on these dates. Booked trips are already flagged: replace the truck or reschedule each one. Acknowledging only records that you have seen it.</p>
        </div>
        {pending.length > 0 && (
          <button type="button" aria-expanded={expanded} aria-controls="maintenance-review-list" onClick={() => setExpanded((open) => !open)} className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-[#d8dee8] bg-white px-4 text-sm font-semibold text-[#344158] hover:border-black focus-visible:border-black focus-visible:!outline-none focus-visible:!ring-0">
            {expanded ? 'Hide' : 'Review all'}
            {expanded ? <ChevronUp aria-hidden="true" className="size-4" /> : <ChevronDown aria-hidden="true" className="size-4" />}
          </button>
        )}
      </div>
      {feed?.stale && (
        <p role="status" className="mt-2 text-xs font-semibold text-red-700">
          VMMMS schedules are out of date. {feed.lastReadAt ? `Last read ${when(feed.lastReadAt)}.` : 'Not read since BMS started.'} Check with VMMMS before assigning.
        </p>
      )}
      <ul id="maintenance-review-list" hidden={!expanded} className="mt-3 divide-y divide-amber-200 border-t border-amber-200">
        {pending.map((item) => (
          <li key={item.id} className="py-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-800">
                <span className="font-semibold">{item.plateNumber}</span> · {item.workOrderNumber} · {dates(item)}
              </p>
              {user?.role === 'Operations' ? (
                <button type="button" disabled={busy} onClick={() => { setConfirmingId(item.id); load(); }} className="h-9 rounded-lg bg-[#1a1f6e] px-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">Acknowledge</button>
              ) : (
                <span className="text-xs font-medium text-slate-600">Not acknowledged</span>
              )}
            </div>
            {item.trips.length > 0 && (
              <ul className="mt-1.5 space-y-1">
                {item.trips.map((trip) => (
                  <li key={trip.bookingUuid} className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
                    <span className="font-medium">{trip.bookingNo ?? 'Booking'}</span>
                    {trip.client && <span>{trip.client}</span>}
                    <span className={`rounded-full border px-2 py-0.5 font-medium ${TRIP_TONE[trip.status]}`}>{trip.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      <Dialog open={!!confirming} onOpenChange={(open) => { if (!open && !busy) setConfirmingId(null); }}>
        {confirming && (
          <DialogContent hideCloseButton aria-describedby={undefined} className="!flex !flex-col w-[calc(100%-2rem)] max-w-[560px] max-h-[calc(100dvh-2rem)] gap-0 overflow-hidden rounded-2xl border-0 bg-white p-0 shadow-xl sm:rounded-2xl">
            <ModalHeader title="Acknowledge maintenance" subtitle={confirming.workOrderNumber} closeLabel="Close acknowledge dialog" closeDisabled={busy} onClose={() => setConfirmingId(null)} />
            <div className="min-h-0 overflow-y-auto bg-[#f1f3fb] p-5">
              <div className="rounded-xl border border-slate-200 bg-white px-[18px] py-4">
                <p className="text-[11px] font-bold uppercase tracking-widest text-slate-500">Maintenance</p>
                <p className="mt-2 text-lg font-bold text-[#1a1f6e]">{confirming.plateNumber}</p>
                <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-700">
                  <Calendar aria-hidden="true" className="size-4 text-slate-500" />
                  <span>{range(confirming.startDate, confirming.endDate)}</span>
                  <span className="rounded-full bg-[#eaecf8] px-2.5 py-0.5 text-xs font-bold text-[#1a1f6e]">{dayCount(confirming.startDate, confirming.endDate)}</span>
                </p>
              </div>
              <div className="mt-5 flex items-center gap-2">
                <span aria-hidden="true" className="h-4 w-[3px] rounded-full bg-[#e8b800]" />
                <h3 className="text-[11px] font-bold uppercase tracking-widest text-[#1a1f6e]">Affected bookings</h3>
                <span className="rounded-full bg-[#e4e7f5] px-2.5 py-0.5 text-[11px] font-bold text-[#1a1f6e]">{affected.length}</span>
              </div>
              {affected.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {affected.map((trip) => (
                    <li key={trip.bookingUuid} className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-white px-3.5 py-3">
                      {trip.serviceDate && (
                        <time dateTime={trip.serviceDate} className="flex size-[46px] shrink-0 flex-col items-center justify-center rounded-lg bg-[#eaecf8] text-[#1a1f6e]">
                          <span className="text-[10px] font-bold uppercase leading-none">{day(trip.serviceDate, { month: 'short' })}</span>
                          <span className="mt-1 text-lg font-bold leading-none">{day(trip.serviceDate, { day: 'numeric' })}</span>
                        </time>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-slate-900">{trip.client ?? 'Booking'}</p>
                        {trip.bookingNo && <p className="mt-0.5 truncate font-mono text-xs text-slate-500">{trip.bookingNo}</p>}
                      </div>
                      <span className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold ${TRIP_TONE[trip.status]}`}>{trip.status}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 rounded-xl border border-slate-200 bg-white px-[18px] py-4 text-sm text-slate-700">There are no affected booking dates during the set maintenance schedule.</p>
              )}
            </div>
            <div className="flex shrink-0 justify-end gap-2.5 bg-white px-5 py-3.5">
              <button type="button" disabled={busy} onClick={() => setConfirmingId(null)} className="h-10 rounded-lg bg-slate-100 px-[22px] text-sm font-bold text-slate-600 hover:bg-slate-200 disabled:opacity-50">Cancel</button>
              <button type="button" disabled={busy} onClick={() => void acknowledge(confirming)} className="h-10 rounded-lg bg-[#1a1f6e] px-6 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">Acknowledge</button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}
