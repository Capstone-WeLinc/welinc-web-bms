import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Wrench } from 'lucide-react';
import { toast } from '../../lib/toast';
import { api } from '../../lib/api';
import { apiProblem } from '../../lib/api-shapes';
import { expediteState, repairDate, type ActiveRepair, type AffectedTrip, type Expedite } from '../../lib/repairs';
import { useAuthStore } from '../../store/authStore';
import { Dialog, DialogContent } from '../ui/Dialog';
import ModalHeader from '../ui/ModalHeader';


function useBmsRole() {
  return useAuthStore((state) => state.user?.roles.find((item) => item.system === 'BMS')?.role);
}

/**
 * The truck's open repair, read live from VRMS, with the expedite requests about it.
 * Operations and Admin see the requests; only Admin can retry a failed one.
 */
export function RepairPanel({ vehicleId, jobOrderNumber, onClose }: { vehicleId: string; jobOrderNumber?: string | null; onClose?: () => void }) {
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

  const [touched, setTouched] = useState(false);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
  const reasonError = !touched ? undefined
    : !reason.trim() ? 'Enter a reason for the expedite request.'
      : reason.trim().length < 5 ? 'The reason must be at least 5 characters.' : undefined;
  const neededByError = neededBy && neededBy < today ? 'Needed by can\'t be in the past.' : undefined;

  const send = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (reason.trim().length < 5 || neededByError) return;
    void run(() => api.post<Expedite>('/dispatch/repairs/expedites', { jobOrderNumber, reason: reason.trim(), ...(neededBy && { neededBy }) }))
      .then(() => setTouched(false));
  };

  const details = state === 'loading' ? <p className="text-slate-500">Loading the repair from VRMS…</p>
    : state === 'failed' ? <p role="alert" className="text-rose-700">Repair details are unavailable right now.</p>
      : !repair ? <p className="text-slate-500">No open repair.</p>
        : (
          <dl className="grid grid-cols-2 gap-x-5 gap-y-3">
            <div><dt className="text-xs text-slate-500">Ticket</dt><dd className="font-mono font-medium">{repair.repairTicketNumber}</dd></div>
            <div><dt className="text-xs text-slate-500">Status</dt><dd>{repair.repairStatusLabel}</dd></div>
            <div><dt className="text-xs text-slate-500">Issues done</dt><dd>{repair.issuesResolved} of {repair.issuesTotal}</dd></div>
            <div><dt className="text-xs text-slate-500">Expected back</dt><dd>{repairDate(repair.expectedReturnAt)}</dd></div>
            <div className="col-span-2"><dt className="text-xs text-slate-500">Reason</dt><dd>{repair.reason}</dd></div>
          </dl>
        );

  const requests = expedites.length > 0 && (
    <ul className="divide-y divide-slate-100">
      {expedites.map((item) => (
        <li key={item.requestId} className="py-2 first:pt-0 last:pb-0">
          <p className="font-medium"><span className="font-mono">{item.jobOrderNumber}</span> · {expediteState(item)}</p>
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
  );

  const canAsk = Boolean(office && jobOrderNumber && (repair || state === 'failed'));

  // On the vehicle details page: the plain read, no expedite form
  if (!onClose) {
    return <div className="space-y-3 text-sm text-slate-800">{details}{requests && <div className="border-t border-slate-100 pt-3">{requests}</div>}</div>;
  }

  // In the Truck repair dialog: the One UI layout (cards on a grey body, footer actions)
  return (
    <form noValidate onSubmit={send} className="flex min-h-0 flex-1 flex-col text-sm text-slate-800">
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-[#f1f4fa] p-4">
        <Card title="Repair">{details}</Card>
        {requests && <Card title="Expedite requests">{requests}</Card>}
        {canAsk && (
          <Card title={`Ask VRMS to expedite for ${jobOrderNumber}`}>
            <div className="space-y-4">
              <div>
                <label htmlFor="expedite-reason" className="text-sm font-medium text-slate-700">Reason<span className="ml-1 text-red-600">*</span></label>
                <textarea id="expedite-reason" rows={3} maxLength={1000} value={reason} aria-invalid={Boolean(reasonError)}
                  placeholder="Why does this Job Order need the truck sooner?"
                  onChange={(event) => setReason(event.target.value)} onBlur={() => setTouched(true)}
                  className={`mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:ring-2 ${reasonError ? 'border-red-500 focus:ring-red-500/10' : 'border-slate-300 focus:border-[#1a1f6e] focus:ring-[#1a1f6e]/20'}`} />
                <div className="mt-1.5 flex justify-between gap-2">
                  <span className="text-sm font-medium text-red-600">{reasonError}</span>
                  <span className="shrink-0 text-xs text-slate-400">{reason.length}/1000</span>
                </div>
              </div>
              <div>
                <label htmlFor="expedite-needed-by" className="text-sm font-medium text-slate-700">Needed by <span className="font-normal text-slate-400">(optional)</span></label>
                <input id="expedite-needed-by" type="date" min={today} value={neededBy} aria-invalid={Boolean(neededByError)}
                  onChange={(event) => setNeededBy(event.target.value)}
                  className={`mt-1.5 h-11 w-full rounded-lg border bg-white px-3 text-base text-slate-900 outline-none transition focus:ring-2 ${neededByError ? 'border-red-500 focus:ring-red-500/10' : 'border-slate-300 focus:border-[#1a1f6e] focus:ring-[#1a1f6e]/20'}`} />
                {neededByError && <span className="mt-1.5 block text-sm font-medium text-red-600">{neededByError}</span>}
              </div>
            </div>
          </Card>
        )}
      </div>
      <footer className="flex shrink-0 justify-end gap-2 border-t border-slate-200 bg-white px-4 py-3">
        <button type="button" disabled={busy} onClick={onClose}
          className="inline-flex h-10 w-fit items-center justify-center whitespace-nowrap rounded-lg border border-slate-300 bg-white px-5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/30 disabled:cursor-not-allowed disabled:opacity-50">
          {canAsk ? 'Cancel' : 'Close'}
        </button>
        {canAsk && (
          <button type="submit" disabled={busy}
            className="inline-flex h-10 w-fit items-center whitespace-nowrap rounded-lg bg-[#030848] px-5 text-sm font-semibold text-white hover:bg-[#141a6b] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8b800] disabled:opacity-50">
            {busy ? 'Sending…' : 'Send expedite request'}
          </button>
        )}
      </footer>
    </form>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
      <h3 className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#1a1f6e]">
        <span aria-hidden="true" className="h-4 w-[3px] rounded-full bg-[#e8b800]" />
        {title}
      </h3>
      <div className="mt-3">{children}</div>
    </section>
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
          {open && <RepairPanel vehicleId={trip.vehicleId} jobOrderNumber={trip.jobOrderNumber} onClose={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
