import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api';
import { apiProblem } from '../../lib/api-shapes';
import { expediteState, repairDate, type ActiveRepair, type AffectedTrip, type Expedite } from '../../lib/repairs';
import { useAuthStore } from '../../store/authStore';
import { Dialog, DialogContent } from '../ui/Dialog';
import ModalHeader from '../ui/ModalHeader';

const BUTTON = 'rounded-lg bg-[#1a1f6e] px-3 py-2 text-sm font-medium text-white disabled:opacity-50';
const FIELD = 'mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm';

function useBmsRole() {
  return useAuthStore((state) => state.user?.roles.find((item) => item.system === 'BMS')?.role);
}

/**
 * The truck's open repair, read live from VRMS, with the expedite requests about it.
 * Operations and Admin see the requests; only Admin can retry a failed one.
 */
export function RepairPanel({ vehicleId, jobOrderNumber }: { vehicleId: string; jobOrderNumber?: string | null }) {
  const role = useBmsRole();
  const office = role === 'ADMIN' || role === 'OPERATIONS';
  const [repair, setRepair] = useState<ActiveRepair | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [expedites, setExpedites] = useState<Expedite[]>([]);
  const [reason, setReason] = useState('');
  const [neededBy, setNeededBy] = useState('');
  const [busy, setBusy] = useState(false);

  const loadExpedites = useCallback(async () => {
    if (!office) return;
    try {
      const { data } = await api.get<{ items: Expedite[] }>('/dispatch/repairs/expedites');
      setExpedites(data.items.filter((item) => item.vehicleId === vehicleId));
    } catch (error) {
      console.error('Failed to load expedite requests', error);
    }
  }, [office, vehicleId]);

  useEffect(() => {
    let active = true;
    setState('loading');
    api.get<{ repair: ActiveRepair | null }>(`/dispatch/repairs/vehicles/${encodeURIComponent(vehicleId)}/active`)
      .then(({ data }) => { if (active) { setRepair(data.repair); setState('ready'); } })
      .catch((error) => { console.error('Failed to load the active repair', error); if (active) setState('failed'); });
    void loadExpedites();
    return () => { active = false; };
  }, [vehicleId, loadExpedites]);

  const run = async (work: () => Promise<{ data: Expedite }>) => {
    setBusy(true);
    try {
      const { data } = await work();
      if (data.sendStatus === 'FAILED') toast.error('VRMS did not take the request', { description: data.lastError ?? undefined });
      else toast.success(data.sendStatus === 'SENT' ? 'Sent to VRMS' : 'Saved. It will be sent when VRMS answers.');
      setReason('');
      setNeededBy('');
      await loadExpedites();
    } catch (error) {
      toast.error(apiProblem(error).message || 'The request failed');
    } finally {
      setBusy(false);
    }
  };

  const send = (event: FormEvent) => {
    event.preventDefault();
    void run(() => api.post<Expedite>('/dispatch/repairs/expedites', { jobOrderNumber, reason: reason.trim(), ...(neededBy && { neededBy }) }));
  };

  return (
    <div className="space-y-3 text-sm text-slate-800">
      {state === 'loading' && <p className="text-slate-500">Loading the repair from VRMS…</p>}
      {state === 'failed' && <p role="alert" className="text-rose-700">Repair details are unavailable right now.</p>}
      {state === 'ready' && !repair && <p className="text-slate-500">No open repair.</p>}
      {state === 'ready' && repair && (
        <dl className="grid grid-cols-2 gap-x-5 gap-y-3">
          <div><dt className="text-xs text-slate-500">Ticket</dt><dd>{repair.repairTicketNumber}</dd></div>
          <div><dt className="text-xs text-slate-500">Status</dt><dd>{repair.repairStatusLabel}</dd></div>
          <div><dt className="text-xs text-slate-500">Issues done</dt><dd>{repair.issuesResolved} of {repair.issuesTotal}</dd></div>
          <div><dt className="text-xs text-slate-500">Expected back</dt><dd>{repairDate(repair.expectedReturnAt)}</dd></div>
          <div className="col-span-2"><dt className="text-xs text-slate-500">Reason</dt><dd>{repair.reason}</dd></div>
        </dl>
      )}

      {expedites.length > 0 && (
        <ul className="divide-y divide-slate-100 border-t border-slate-100">
          {expedites.map((item) => (
            <li key={item.requestId} className="py-2">
              <p className="font-medium">{item.jobOrderNumber} · {expediteState(item)}</p>
              <p className="break-words text-slate-600">{item.reason}</p>
              {item.decisionReason && <p className="text-slate-600">VRMS: {item.decisionReason}</p>}
              {item.decision === 'ACCEPTED' && item.expectedReturnAt && <p className="text-slate-600">New expected date: {repairDate(item.expectedReturnAt)}</p>}
              {role === 'ADMIN' && item.sendStatus === 'FAILED' && (
                <button type="button" disabled={busy} className="mt-1 font-medium text-[#1a1f6e] underline disabled:opacity-50"
                  onClick={() => void run(() => api.post<Expedite>(`/dispatch/repairs/expedites/${item.requestId}/retry`))}>
                  Retry
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {office && jobOrderNumber && (repair || state === 'failed') && (
        <form onSubmit={send} className="space-y-2 border-t border-slate-100 pt-3">
          <p className="font-medium">Ask VRMS to expedite for {jobOrderNumber}</p>
          <label className="block">Reason
            <textarea required minLength={5} maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} className={FIELD} />
          </label>
          <label className="block">Needed by (optional)
            <input type="date" value={neededBy} onChange={(event) => setNeededBy(event.target.value)} className={FIELD} />
          </label>
          <button type="submit" disabled={busy || reason.trim().length < 5} className={BUTTON}>{busy ? 'Sending…' : 'Send expedite request'}</button>
        </form>
      )}
    </div>
  );
}

/** "Affected by repair REP-…" on a trip's row. Opens the repair and, for Operations, the expedite form. */
export function RepairFlag({ trip }: { trip?: AffectedTrip }) {
  const [open, setOpen] = useState(false);
  if (!trip) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className="mt-1 flex w-fit items-center gap-1 whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900 hover:bg-amber-200">
        <Wrench className="h-3 w-3" aria-hidden="true" />{trip.label}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent hideCloseButton aria-describedby={undefined} className="!flex !flex-col w-[calc(100%-2rem)] max-w-md max-h-[calc(100dvh-2rem)] min-h-0 overflow-hidden rounded-2xl border-0 bg-white p-0 gap-0 shadow-xl">
          <ModalHeader title="Truck repair" subtitle={`${trip.plateNumber} · ${trip.bookingNumber ?? ''}`} closeLabel="Close truck repair" />
          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            {open && <RepairPanel vehicleId={trip.vehicleId} jobOrderNumber={trip.jobOrderNumber} />}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
