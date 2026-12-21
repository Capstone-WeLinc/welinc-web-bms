import { useCallback, useEffect, useState } from 'react';
import { Wrench } from 'lucide-react';
import { api } from '../../lib/api';
import { toast } from '../../lib/toast';
import { useApp } from '../../contexts/AppContext';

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

export default function MaintenanceReviews({ onDecided }: { onDecided: () => void }) {
  const { user } = useApp();
  const [items, setItems] = useState<Review[]>([]);
  const [feed, setFeed] = useState<Feed | null>(null);
  const [busy, setBusy] = useState(false);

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
      load();
    }
  };

  if (!items.length && !feed?.stale) return null;

  return (
    <section aria-label="Maintenance to review" className="rounded-xl border border-amber-200 bg-amber-50 p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
        <Wrench aria-hidden="true" className="size-4" /> Maintenance to review ({items.length})
      </h2>
      <p className="mt-1 text-xs text-slate-600">These trucks cannot be assigned on these dates. Booked trips are already flagged: replace the truck or reschedule each one. Acknowledging only records that you have seen it.</p>
      {feed?.stale && (
        <p role="status" className="mt-2 text-xs font-semibold text-red-700">
          VMMMS schedules are out of date. {feed.lastReadAt ? `Last read ${when(feed.lastReadAt)}.` : 'Not read since BMS started.'} Check with VMMMS before assigning.
        </p>
      )}
      <ul className="mt-3 divide-y divide-amber-200">
        {items.map((item) => (
          <li key={item.id} className="py-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-800">
                <span className="font-semibold">{item.plateNumber}</span> · {item.workOrderNumber} · {item.startDate === item.endDate ? item.startDate : `${item.startDate} to ${item.endDate}`}
              </p>
              {item.acknowledged ? (
                <span className="text-xs font-medium text-slate-600">Acknowledged{item.acknowledgedAt ? ` ${when(item.acknowledgedAt)}` : ''}</span>
              ) : user?.role === 'Operations' ? (
                <button type="button" disabled={busy} onClick={() => void acknowledge(item)} className="h-9 rounded-lg bg-[#1a1f6e] px-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">Acknowledge</button>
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
                    {trip.serviceDate && <span>{trip.serviceDate}</span>}
                    <span className={`rounded-full border px-2 py-0.5 font-medium ${TRIP_TONE[trip.status]}`}>{trip.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
