import { useState } from 'react';
import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api';
import { apiProblem } from '../../lib/api-shapes';
import type { DuplicateBooking } from '../../lib/duplicates';
import { Dialog, DialogContent } from '../ui/Dialog';
import ModalHeader from '../ui/ModalHeader';

/**
 * "Possible duplicate" on a booking's row, opening the bookings it matches (spec bms/0071).
 * Only Customer Support gets `onDismissed`, and with it the "Not a duplicate" button.
 */
export default function DuplicateFlag({ bookingId, others, onDismissed }: { bookingId: string; others?: DuplicateBooking[]; onDismissed?: () => void }) {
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
          <ModalHeader title="Possible duplicate" subtitle="Same client, date and pickup address" closeLabel="Close possible duplicate" />
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#f1f4fa] p-4 text-sm text-slate-800">
            {onDismissed && <p>Contact the client first. If it was booked twice, request cancellation of the extra booking. If they need both, choose Not a duplicate.</p>}
            {others.map((other) => (
              <section key={other.id} className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
                <p className="font-semibold">{other.bookingNo} · {other.status}</p>
                <p>{other.client}</p>
                <p>{other.date}{other.preferredTime ? `, ${other.preferredTime}` : ''}</p>
                <p className="break-words">{other.pickupAddress}</p>
                <p className="flex flex-wrap gap-x-4 gap-y-1">
                  {other.contact && <a href={`tel:${other.contact.replace(/[^\d+]/g, '')}`} className="font-medium text-[#1a1f6e] underline">{other.contact}</a>}
                  {other.email && <a href={`mailto:${other.email}?subject=${encodeURIComponent(`Your booking ${other.bookingNo}`)}`} className="break-all font-medium text-[#1a1f6e] underline">{other.email}</a>}
                </p>
                {onDismissed && (
                  <button type="button" disabled={busy} onClick={() => void dismiss(other.id)}
                    className="mt-3 inline-flex h-10 items-center rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                    Not a duplicate
                  </button>
                )}
              </section>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
