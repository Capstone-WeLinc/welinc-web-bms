import { useState, type ReactNode } from 'react';
import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api';
import { apiProblem } from '../../lib/api-shapes';
import type { DuplicateBooking } from '../../lib/duplicates';
import { Dialog, DialogContent } from '../ui/Dialog';
import ModalHeader from '../ui/ModalHeader';
import StatusBadge from './StatusBadge';
import { normalizeBookingStatus } from '../../lib/booking';

type Props = {
  bookingId: string;
  others?: DuplicateBooking[];
  onDismissed?: () => void;
  onRequestCancel?: (other: DuplicateBooking) => void;
};

/**
 * "Possible duplicate" on a booking's row, opening the bookings it matches (spec bms/0071).
 * Only Customer Support gets `onDismissed` and `onRequestCancel`, and with them the two buttons.
 */
export default function DuplicateFlag({ bookingId, others, onDismissed, onRequestCancel }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!others?.length) return null;

  const dismiss = async (otherId: string) => {
    setBusy(true);
    try {
      await api.post(`/booking/${bookingId}/not-duplicate`, { otherId });
      toast.success('Marked as not a duplicate');
      onDismissed?.();
    } catch (error) {
      toast.error(apiProblem(error).message || 'Unable to save that');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className="mt-1 flex w-fit items-center gap-1 whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900 hover:bg-amber-200">
        <Copy className="h-3 w-3" aria-hidden="true" />Possible duplicate
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent hideCloseButton aria-describedby={undefined} className="!flex !flex-col w-[calc(100%-2rem)] max-w-md max-h-[calc(100dvh-2rem)] min-h-0 overflow-hidden rounded-2xl border-0 bg-white p-0 gap-0 shadow-xl">
          <ModalHeader title="Possible duplicate" subtitle={others.length === 1 ? others[0].bookingNo : `${others.length} matching bookings`} closeLabel="Close possible duplicate" />
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-[#f1f4fa] p-4 text-sm text-slate-800">
            {others.map((other) => (
              <div key={other.id} className="space-y-3">
                <Card title={others.length === 1 ? 'Booking summary' : other.bookingNo}
                  badge={<StatusBadge status={normalizeBookingStatus(other.status)} size="xs" variant="outline" />}>
                  <p className="text-slate-500">Same client, date and pickup address</p>
                  <dl className="mt-3 grid grid-cols-2 gap-x-5 gap-y-3">
                    <div><dt className="text-slate-500">Client</dt><dd className="break-words font-semibold">{other.client}</dd></div>
                    <div><dt className="text-slate-500">Schedule</dt><dd className="font-semibold">{other.date}{other.preferredTime ? `, ${other.preferredTime}` : ''}</dd></div>
                    <div className="col-span-2"><dt className="text-slate-500">Pickup address</dt><dd className="break-words font-semibold">{other.pickupAddress}</dd></div>
                  </dl>
                </Card>
                {onDismissed && <Card title="Contact client">
                  {other.email ? (
                    <a href={`mailto:${other.email}?subject=${encodeURIComponent(`Your booking ${other.bookingNo}`)}`}
                      className="inline-flex min-h-10 max-w-full items-center break-all rounded-lg bg-[#1a1f6e] px-4 py-2 font-semibold text-white hover:bg-[#141a6b]">
                      Email {other.email}
                    </a>
                  ) : <p className="text-slate-500">No email on this booking.</p>}
                </Card>}
                {(onDismissed || onRequestCancel) && (
                  <div className="flex flex-wrap justify-end gap-3">
                    {onDismissed && (
                      <button type="button" disabled={busy} onClick={() => void dismiss(other.id)}
                        className="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-white px-4 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                        Not a duplicate
                      </button>
                    )}
                    {onRequestCancel && (
                      <button type="button" disabled={busy} onClick={() => { setOpen(false); onRequestCancel(other); }}
                        className="inline-flex h-10 items-center rounded-lg border border-red-300 bg-white px-4 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">
                        Request cancellation
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Card({ title, badge, children }: { title: string; badge?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1a1f6e]">
          <span aria-hidden="true" className="h-4 w-[3px] rounded-full bg-[#e8b800]" />
          {title}
        </h3>
        {badge}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}
