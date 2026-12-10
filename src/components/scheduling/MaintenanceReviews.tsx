import { useCallback, useEffect, useState } from 'react';
import { Wrench } from 'lucide-react';
import { api } from '../../lib/api';
import { toast } from '../../lib/toast';

/** Spec bms/0072: VMMS maintenance waiting for review. The truck is already blocked on these dates. */
type Review = { id: string; plateNumber: string; startDate: string; endDate: string; workOrderNumber: string; reviewReason: string | null };
type Feed = { stale: boolean; lastReadAt: string | null };

export default function MaintenanceReviews({ onDecided }: { onDecided: () => void }) {
  const [items, setItems] = useState<Review[]>([]);
  const [feed, setFeed] = useState<Feed | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.get<{ items: Review[]; feed?: Feed }>('/scheduling/maintenance-reviews')
      .then(({ data }) => { setItems(data?.items ?? []); setFeed(data?.feed ?? null); })
      .catch(() => setItems([]));
  }, []);
  useEffect(load, [load]);

  const decide = async (item: Review, action: 'approve' | 'reject') => {
    setBusy(true);
    try {
      await api.post(`/scheduling/maintenance-reviews/${item.id}/${action}`, action === 'reject' ? { reason: reason.trim() } : {});
      toast.success(action === 'approve' ? 'Maintenance approved' : 'Rejection saved. The truck stays blocked.');
      setRejecting(null);
      setReason('');
      onDecided();
    } catch {
      toast.error('That did not save. The schedule may have changed.');
    } finally {
      setBusy(false);
      load();
    }
  };

  if (!items.length && !feed?.stale) return null;
  const button = 'h-9 rounded-lg px-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <section aria-label="Maintenance to review" className="rounded-xl border border-amber-200 bg-amber-50 p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
        <Wrench aria-hidden="true" className="size-4" /> Maintenance to review ({items.length})
      </h2>
      <p className="mt-1 text-xs text-slate-600">These trucks cannot be assigned on these dates. Approving also flags booked trips. Rejecting records your reason; the block stays until VMMS changes the schedule.</p>
      {feed?.stale && (
        <p role="status" className="mt-2 text-xs font-semibold text-red-700">
          VMMS schedules are out of date. {feed.lastReadAt ? `Last read ${new Date(feed.lastReadAt).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}.` : 'Not read since BMS started.'} Check with VMMS before assigning.
        </p>
      )}
      <ul className="mt-3 divide-y divide-amber-200">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
            <p className="text-sm text-slate-800">
              <span className="font-semibold">{item.plateNumber}</span> · {item.workOrderNumber} · {item.startDate === item.endDate ? item.startDate : `${item.startDate} to ${item.endDate}`}
              {item.reviewReason && <span className="block text-xs text-red-700">Rejected: {item.reviewReason}. Tell VMMS.</span>}
            </p>
            {rejecting === item.id ? (
              <div className="flex flex-wrap items-center gap-2">
                <input aria-label="Reason for rejecting" placeholder="Reason" maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm" />
                <button type="button" disabled={busy || !reason.trim()} onClick={() => void decide(item, 'reject')} className={`${button} bg-red-600 text-white`}>Reject</button>
                <button type="button" disabled={busy} onClick={() => setRejecting(null)} className={`${button} text-slate-700`}>Back</button>
              </div>
            ) : (
              <div className="flex gap-2">
                <button type="button" disabled={busy} onClick={() => void decide(item, 'approve')} className={`${button} bg-[#1a1f6e] text-white`}>Approve</button>
                <button type="button" disabled={busy} onClick={() => { setRejecting(item.id); setReason(''); }} className={`${button} border border-slate-300 bg-white text-slate-700`}>Reject</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
