import { ClipboardList, Eye, Info, Pencil, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ScheduleEntry } from '../../../lib/types';
import { type ScheduleCrew } from '../ScheduleCalendar';
import { formatScheduleAddress, parseScheduleTime, rescheduleReason } from '../scheduleRules';

const outlineButtonClass = 'inline-flex h-9 w-fit items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/30';

function DetailRow({ label, value, tone = 'default' }: { label: string; value: string; tone?: 'default' | 'muted' | 'alert' }) {
  const valueClass = tone === 'muted' ? 'text-slate-400' : tone === 'alert' ? 'font-medium text-red-700' : 'font-medium text-slate-900';
  return (
    <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-3 text-sm">
      <dt className="text-slate-600">{label}</dt>
      <dd className={`break-words ${valueClass}`}>{value}</dd>
    </div>
  );
}

function DetailGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
      <h4 className="mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#1a1f6e]"><span aria-hidden="true" className="h-4 w-[3px] rounded-full bg-[#e8b800]" />{title}</h4>
      {children}
    </section>
  );
}

const readableService = (value: string) => (value === value.toUpperCase() ? value.charAt(0) + value.slice(1).toLowerCase() : value);

type Props = {
  entry: ScheduleEntry;
  crew: ScheduleCrew;
  conflicts: string[];
  canAssign: boolean;
  note: string | null;
  onView: (entry: ScheduleEntry) => void;
  onAssign: (entry: ScheduleEntry) => void;
};

/** The booking card: job details, route, truck and team, and actions. */
export default function BookingCard({ entry, crew, conflicts, canAssign, note, onView, onAssign }: Props) {
  const dispatch = parseScheduleTime(entry.dispatchTime)?.label ?? entry.dispatchTime;
  const noCrewYet = crew.truck === 'Not assigned' && crew.driver === 'Not assigned' && crew.helpers === 'Not assigned' && crew.garage === 'Not assigned';
  return (
    <article>
      <div className="space-y-3 bg-[#f1f4fa] p-4">
        {canAssign && rescheduleReason(entry) && (
          <p role="note" className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{note}</span>
          </p>
        )}
                  {conflicts.length > 0 && (
                    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                      <p className="flex items-center gap-2 font-semibold"><TriangleAlert size={16} aria-hidden="true" />Reassignment required</p>
                      <ul className="mt-1 list-inside list-disc">{conflicts.map((message, index) => <li key={`${message}-${index}`}>{message}</li>)}</ul>
                      {canAssign && !rescheduleReason(entry) && <button type="button" onClick={() => onAssign(entry)} className="mt-3 rounded-lg bg-red-700 px-3 py-2 text-sm font-semibold text-white hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700/40">
                        Reassign team
                      </button>}
                    </div>
                  )}
                  <DetailGroup title="Job details">
                    <dl className="space-y-1.5">
                      <DetailRow label="Booking no." value={entry.bookingNo ?? '-'} />
                      {entry.service && <DetailRow label="Service" value={readableService(entry.service)} />}
                      {dispatch && <DetailRow label="Dispatch" value={dispatch} />}
                      {entry.deliveryType && <DetailRow label="Delivery" value={entry.deliveryType === 'Inhouse' ? 'In house' : 'Subcon'} />}
                      {entry.permitRequired && <DetailRow label="Permit" value="Required" tone="alert" />}
                    </dl>
                  </DetailGroup>

                  <DetailGroup title="Route">
                    <div className="flex min-w-0 gap-3">
                      <div aria-hidden="true" className="flex w-3 shrink-0 flex-col items-center py-1">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#1a1f6e]" />
                        <span className="my-1 min-h-6 flex-1 border-l-2 border-dashed border-slate-300" />
                        <span className="h-2.5 w-2.5 rounded-full bg-[#e8b800]" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-3">
                        <div><p className="text-sm text-slate-600">Pickup</p><p className="break-words text-sm font-medium leading-relaxed text-slate-900">{formatScheduleAddress(entry.origin)}</p></div>
                        <div><p className="text-sm text-slate-600">Drop-off</p><p className="break-words text-sm font-medium leading-relaxed text-slate-900">{formatScheduleAddress(entry.destination)}</p></div>
                      </div>
                    </div>
                  </DetailGroup>

                  <DetailGroup title="Truck and team">
                    {noCrewYet ? (
                      <p className="text-sm text-slate-600">No truck or team assigned yet.</p>
                    ) : (
                      <dl className="space-y-1.5">
                        <DetailRow label="Truck" value={crew.truck} tone={crew.truckMissing ? 'muted' : 'default'} />
                        <DetailRow label="Driver" value={crew.driver} tone={crew.driver === 'Not assigned' ? 'muted' : 'default'} />
                        <DetailRow label="Helpers" value={crew.helpers} tone={crew.helpers === 'Not assigned' ? 'muted' : 'default'} />
                        <DetailRow label="Garage" value={crew.garage} tone={crew.garage === 'Not assigned' ? 'muted' : 'default'} />
                      </dl>
                    )}
                  </DetailGroup>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {canAssign && entry.status === 'Unassigned' && !rescheduleReason(entry) ? (
                      <button type="button" onClick={() => onAssign(entry)} className="inline-flex h-10 w-fit items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#030848] px-5 text-sm font-medium text-white hover:bg-[#1a1f6e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/40 focus-visible:ring-offset-2"><ClipboardList size={15} aria-hidden="true" />Assign</button>
                    ) : (
                      <button type="button" onClick={() => onView(entry)} className={outlineButtonClass}><Eye size={15} aria-hidden="true" />View</button>
                    )}
                    {canAssign && !rescheduleReason(entry) && entry.status === 'Assigned' && conflicts.length === 0 && (
                      <button type="button" onClick={() => onAssign(entry)} className={outlineButtonClass}><Pencil size={15} aria-hidden="true" />Edit</button>
                    )}
                  </div>
      </div>
    </article>
  );
}
