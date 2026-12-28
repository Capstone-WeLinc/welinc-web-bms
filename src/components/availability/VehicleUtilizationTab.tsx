import { type ReactNode, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { CalendarDays, Eye, Filter, Gauge, ListChecks, RefreshCw, RotateCw } from 'lucide-react';
import { api } from '../../lib/api';
import { toast } from '../../lib/toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/Select';
import { Dialog, DialogContent } from '../ui/Dialog';
import ModalHeader from '../ui/ModalHeader';
import { FilterChoice, FilterSection, FilterSelect } from '../ui/FilterPanel';

type FlowEStatus = 'BLOCKED' | 'PENDING' | 'DELIVERED' | 'FAILED';

type FlowEOutboxItem = {
  eventId: string;
  summaryId: string;
  revision: number;
  vmmsVehicleId: string;
  periodStart: string;
  periodEnd: string;
  completedTripCount: number;
  totalDistanceKm: number | string | null;
  status: FlowEStatus;
  blockReason: string | null;
  attempts: number;
  nextAttemptAt: string | null;
  lastStatusCode: number | null;
  lastError: string | null;
  deliveredAt: string | null;
};

type FlowEListResponse = { items: FlowEOutboxItem[]; deliveryEnabled: boolean };

// Same status colors as the Utilization Summaries page (VmmsUtilization.tsx).
const statusClass: Record<FlowEStatus, string> = {
  BLOCKED: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  PENDING: 'bg-blue-50 text-blue-800 ring-blue-600/20',
  DELIVERED: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
  FAILED: 'bg-rose-50 text-rose-800 ring-rose-600/20',
};

const UUID = /[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/gi;
const MONTH_FORMAT = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function monthValue(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(value: string) {
  const [year, month] = value.split('-').map(Number);
  return MONTH_FORMAT.format(new Date(Date.UTC(year, month - 1, 1)));
}

/** Current month and the 23 before it, newest first. */
function monthOptions() {
  const now = new Date();
  return Array.from({ length: 24 }, (_, index) => monthValue(new Date(now.getFullYear(), now.getMonth() - index, 1)));
}

function errorMessage(error: unknown, fallback: string) {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = (error as { response?: { data?: { message?: unknown } } }).response;
    if (typeof response?.data?.message === 'string') return response.data.message.replace(UUID, 'vehicle');
  }
  return fallback;
}

function formatTimestamp(value: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Invalid date';
  return new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' }).format(date);
}

function formatDistance(value: number | string | null) {
  if (value === null) return '—';
  const distance = Number(value);
  return Number.isFinite(distance) ? `${distance.toFixed(3)} km` : 'Invalid distance';
}

/** Plain-language explanation for each status, shown in the View modal. */
function statusReason(item: FlowEOutboxItem): { title: string; text: string } {
  const error = item.lastError?.replace(UUID, 'vehicle').trim();
  switch (item.status) {
    case 'DELIVERED':
      return { title: 'Delivered', text: 'VMMMS accepted this summary. No maintenance approval is implied.' };
    case 'PENDING':
      return { title: 'Pending', text: item.nextAttemptAt ? `Waiting to be sent to VMMMS. Next attempt: ${formatTimestamp(item.nextAttemptAt)}.` : 'Waiting to be sent to VMMMS.' };
    case 'BLOCKED':
      return { title: 'Blocked', text: item.blockReason?.trim() || 'This summary is held and has not been sent to VMMMS.' };
    default:
      return { title: 'Failed', text: error || (item.lastStatusCode ? `VMMMS did not accept this summary (response ${item.lastStatusCode}).` : 'Delivery to VMMMS failed.') };
  }
}

type SortBy = 'period' | 'status';
type SortOrder = 'desc' | 'asc';

const STATUS_FILTERS = ['All', 'DELIVERED', 'PENDING', 'BLOCKED', 'FAILED'] as const;
/** Needs-attention first when ascending. */
const STATUS_RANK: Record<FlowEStatus, number> = { FAILED: 0, BLOCKED: 1, PENDING: 2, DELIVERED: 3 };
const STATUS_LABEL: Record<FlowEStatus, string> = { DELIVERED: 'Delivered', PENDING: 'Pending', BLOCKED: 'Blocked', FAILED: 'Failed' };

/**
 * Filters & sort button for the Summary History card. Same look and controls as the shared FilterPanel,
 * but the panel opens inline: the shared one renders outside the page, which a modal dialog blocks.
 */
function HistoryFilters({ activeCount, onClear, children }: { activeCount: number; onClear: () => void; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Closes the panel only, not the surrounding modal.
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', onKey, true);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', onKey, true); };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? panelId : undefined}
        className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#070b45] ${open || activeCount > 0 ? 'border-[#070b45] bg-[#f6f8fc] text-[#070b45]' : 'border-[#d8dee8] bg-white text-[#344158] hover:border-[#070b45] hover:bg-slate-50'}`}
      >
        <Filter className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
        Filters
        {activeCount > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#070b45] px-1 text-xs text-white">{activeCount}</span>}
      </button>
      {open && (
        <div id={panelId} role="dialog" aria-label="Filter and sort summaries" className="absolute right-0 top-full z-20 mt-2 w-[min(86vw,360px)] rounded-xl border border-[#e0e5ee] bg-white p-4 text-left shadow-[0_14px_36px_rgba(15,23,42,0.16)]">
          <h4 className="text-base font-bold uppercase tracking-wide text-[#141827]">Filters &amp; sort</h4>
          <div className="my-3 h-px bg-[#dde3eb]" />
          <div className="space-y-4">{children}</div>
          <button
            type="button"
            onClick={() => { setOpen(false); onClear(); }}
            className="mt-4 h-10 w-full rounded-lg border-2 border-[#070b45] bg-white text-sm font-bold text-[#070b45] transition-colors hover:bg-[#f6f8fc] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#070b45]"
          >Clear</button>
        </div>
      )}
    </div>
  );
}

function periodText(item: FlowEOutboxItem) {
  return /^\d{4}-\d{2}-/.test(item.periodStart) ? monthLabel(item.periodStart.slice(0, 7)) : `${item.periodStart} – ${item.periodEnd}`;
}

export default function VehicleUtilizationTab({ vehicleId, canManage }: { vehicleId: string; canManage: boolean }) {
  const months = useMemo(monthOptions, []);
  const [items, setItems] = useState<FlowEOutboxItem[]>([]);
  const [deliveryEnabled, setDeliveryEnabled] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [month, setMonth] = useState(months[0]);
  const [formError, setFormError] = useState('');
  const [generating, setGenerating] = useState(false);
  const [retryingEventId, setRetryingEventId] = useState<string | null>(null);
  const [selected, setSelected] = useState<FlowEOutboxItem | null>(null);
  const [periodFilter, setPeriodFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]>('All');
  const [sortBy, setSortBy] = useState<SortBy>('period');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const { data } = await api.get<FlowEListResponse>('/admin/vmms-utilization');
      if (!Array.isArray(data.items) || typeof data.deliveryEnabled !== 'boolean') throw new Error('Unexpected Flow E status response');
      setItems(data.items);
      setDeliveryEnabled(data.deliveryEnabled);
    } catch (error: unknown) {
      setLoadError(errorMessage(error, 'Utilization summaries could not be loaded. Retry the request.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const allRecords = items.filter((item) => item.vmmsVehicleId === vehicleId);
  const periodChoices = [...new Set(allRecords.map((item) => item.periodStart.slice(0, 7)))].sort().reverse();
  // A filter left over from a period that no longer has records would hide everything.
  const activePeriod = periodChoices.includes(periodFilter) ? periodFilter : 'All';
  const records = allRecords
    .filter((item) => (activePeriod === 'All' || item.periodStart.startsWith(activePeriod)) && (statusFilter === 'All' || item.status === statusFilter))
    .sort((a, b) => {
      const direction = sortOrder === 'asc' ? 1 : -1;
      const byPeriod = a.periodStart.localeCompare(b.periodStart);
      const primary = sortBy === 'status' ? STATUS_RANK[a.status] - STATUS_RANK[b.status] : byPeriod;
      // Newest period, then newest revision, breaks ties.
      return primary * direction || byPeriod * -1 || b.revision - a.revision;
    });
  const activeFilterCount = (activePeriod !== 'All' ? 1 : 0) + (statusFilter !== 'All' ? 1 : 0);
  const clearFilters = () => { setPeriodFilter('All'); setStatusFilter('All'); setSortBy('period'); setSortOrder('desc'); };
  // The open dialog follows the refreshed record (e.g. after a retry).
  const current = selected ? records.find((item) => item.eventId === selected.eventId) ?? selected : null;

  const generate = async () => {
    if (!canManage) return;
    setFormError('');
    const [year, monthNumber] = month.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    setGenerating(true);
    try {
      const { data } = await api.post<FlowEOutboxItem>('/admin/vmms-utilization/generate', {
        vmmsVehicleId: vehicleId,
        periodStart: `${month}-01`,
        periodEnd: `${month}-${String(lastDay).padStart(2, '0')}`,
      });
      toast.success(`Saved summary revision ${data.revision}.`);
      await load();
    } catch (error: unknown) {
      setFormError(errorMessage(error, 'Summary generation failed. Check the vehicle, month, and service status.'));
    } finally {
      setGenerating(false);
    }
  };

  const retry = async (item: FlowEOutboxItem) => {
    if (!canManage || !deliveryEnabled || item.status !== 'FAILED') return;
    setRetryingEventId(item.eventId);
    try {
      await api.post(`/admin/vmms-utilization/${encodeURIComponent(item.eventId)}/retry`);
      toast.success('Retry submitted for this event.');
      await load();
    } catch (error: unknown) {
      toast.error(errorMessage(error, 'This event could not be retried.'));
    } finally {
      setRetryingEventId(null);
    }
  };

  const card = 'rounded-2xl border border-slate-200/70 bg-white shadow-sm';

  return (
    <div className="space-y-4">
      {/* Card 1: generate */}
      <section className={`${card} p-4`} aria-labelledby="util-generate-title">
        <div className="flex gap-3">
          <span aria-hidden="true" className="w-[3px] shrink-0 rounded-full bg-[#e8b800]" />
          <div>
            <h3 id="util-generate-title" className="text-base font-semibold text-[#0b0f4a]">Generate Monthly Summary</h3>
            <p className="mt-0.5 text-sm text-slate-600">Create a utilization summary for this vehicle.</p>
          </div>
        </div>
        {canManage ? (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-end">
            <div>
              <span id="util-period-label" className="text-sm font-medium text-slate-700">Reporting Period</span>
              <Select value={month} onValueChange={setMonth}>
                <SelectTrigger aria-labelledby="util-period-label" className="mt-1.5 h-11 w-full rounded-lg border-slate-300 px-3 shadow-none">
                  <span className="flex items-center gap-2"><CalendarDays size={16} aria-hidden="true" className="text-[#1a1f6e]" /><SelectValue /></span>
                </SelectTrigger>
                <SelectContent>
                  {months.map((value) => <SelectItem key={value} value={value} textValue={monthLabel(value)}>{monthLabel(value)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <button
              type="button"
              onClick={() => void generate()}
              disabled={generating || deliveryEnabled === null}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#1a1f6e] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#111652] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/40 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw size={16} aria-hidden="true" className={generating ? 'animate-spin' : ''} />
              {generating ? 'Generating…' : 'Generate Summary'}
            </button>
          </div>
        ) : (
          <p className="mt-3 text-sm text-slate-600">Operations generates utilization summaries. You can review them below.</p>
        )}
        {formError && <p role="alert" className="mt-3 text-sm font-medium text-rose-700">{formError}</p>}
      </section>

      {/* Card 2: history */}
      <section className={card} aria-labelledby="util-history-title">
        <div className="flex items-center justify-between gap-3 px-4 py-3.5">
          <h3 id="util-history-title" className="flex items-center gap-2 text-base font-semibold text-[#0b0f4a]">
            <ListChecks size={18} aria-hidden="true" className="text-[#1a1f6e]" />
            Summary History
          </h3>
          {!loadError && <div className="flex items-center gap-3">
            <span className="hidden text-xs tabular-nums text-slate-500 sm:inline">{records.length ? `Showing 1–${records.length} of ${allRecords.length} records` : `0 of ${allRecords.length} records`}</span>
            <HistoryFilters activeCount={activeFilterCount} onClear={clearFilters}>
              <FilterSection title="Period">
                <FilterSelect
                  label="Reporting period"
                  options={['All', ...periodChoices.map((value) => ({ value, label: monthLabel(value) }))]}
                  value={activePeriod}
                  onChange={setPeriodFilter}
                  allLabel="All periods"
                />
              </FilterSection>
              <FilterSection title="Status">
                <FilterChoice
                  ariaLabel="Status"
                  options={STATUS_FILTERS.map((value) => value === 'All' ? value : { value, label: STATUS_LABEL[value] })}
                  value={statusFilter}
                  onChange={setStatusFilter}
                />
              </FilterSection>
              <FilterSection title="Sort">
                <div className="grid grid-cols-2 gap-3">
                  <FilterSelect<SortBy> label="Sort by" options={[{ value: 'period', label: 'Period' }, { value: 'status', label: 'Status' }]} value={sortBy} onChange={setSortBy} />
                  <FilterSelect<SortOrder>
                    label="Order"
                    options={[{ value: 'desc', label: sortBy === 'period' ? 'Newest first' : 'Delivered first' }, { value: 'asc', label: sortBy === 'period' ? 'Oldest first' : 'Needs attention first' }]}
                    value={sortOrder}
                    onChange={setSortOrder}
                  />
                </div>
              </FilterSection>
            </HistoryFilters>
          </div>}
        </div>
        {loadError ? (
          <div role="alert" className="flex flex-col items-center px-4 pb-8 pt-4 text-center">
            <p className="text-sm font-medium text-rose-700">{loadError}</p>
            <button type="button" onClick={() => void load()} className="mt-3 rounded-lg bg-[#1a1f6e] px-4 py-2 text-sm font-medium text-white">Retry loading</button>
          </div>
        ) : (
          <div className="overflow-x-auto px-4 pb-4">
            <table className="w-full min-w-[600px] overflow-hidden rounded-lg text-left text-sm">
              <thead className="bg-[#1a1f6e] text-xs uppercase tracking-wide text-white">
                <tr>
                  {['Summary', 'Period', 'Trips', 'Distance estimate', 'Status', 'Actions'].map((heading) => (
                    <th key={heading} scope="col" className="whitespace-nowrap px-3 py-2.5 font-semibold">{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 border-x border-b border-slate-200">
                {loading && allRecords.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">Loading summaries…</td></tr>
                ) : records.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">{allRecords.length ? 'No summaries match these filters.' : 'No utilization summaries for this vehicle yet.'}</td></tr>
                ) : records.map((item) => (
                  <tr key={item.eventId} className="align-middle transition-colors hover:bg-slate-50/70">
                    <td className="px-3 py-3">
                      <p className="font-semibold text-slate-900">Monthly summary</p>
                      <p className="mt-0.5 text-xs font-medium text-[#1a1f6e]">Revision {item.revision}</p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-slate-700">{periodText(item)}</td>
                    <td className="px-3 py-3 tabular-nums text-slate-700">{item.completedTripCount}</td>
                    <td className="whitespace-nowrap px-3 py-3 tabular-nums text-slate-700">{formatDistance(item.totalDistanceKm)}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${statusClass[item.status]}`}>{item.status}</span>
                    </td>
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        onClick={() => setSelected(item)}
                        aria-label={`View monthly summary revision ${item.revision}, ${periodText(item)}`}
                        className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/30"
                      >
                        <Eye size={16} aria-hidden="true" />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Dialog open={!!current} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <DialogContent hideCloseButton aria-describedby={undefined} className="!flex !flex-col w-[calc(100%-2rem)] max-w-[520px] max-h-[calc(100dvh-2rem)] min-h-0 overflow-hidden rounded-2xl border-0 bg-white p-0 gap-0 shadow-xl">
          <ModalHeader title="Utilization summary" subtitle={current ? `${periodText(current)} · Revision ${current.revision}` : undefined} closeLabel="Close utilization summary" />
          {current && (
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
              <div className={`rounded-xl px-3 py-2.5 text-sm ring-1 ring-inset ${statusClass[current.status]}`}>
                <p className="text-xs font-semibold uppercase tracking-wide">{current.status}</p>
                <p className="mt-1 break-words">{statusReason(current).text}</p>
              </div>
              <dl className="grid grid-cols-2 gap-x-5 gap-y-4 text-sm">
                {([
                  ['Trips', String(current.completedTripCount)],
                  ['Distance estimate', formatDistance(current.totalDistanceKm)],
                  ['Attempts', String(current.attempts)],
                  ['Next attempt', formatTimestamp(current.nextAttemptAt)],
                  ['Delivered', formatTimestamp(current.deliveredAt)],
                ] as const).map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-slate-600">{label}</dt>
                    <dd className="mt-0.5 break-words font-medium text-slate-900">{value}</dd>
                  </div>
                ))}
              </dl>
              {current.status === 'FAILED' && deliveryEnabled && (canManage ? (
                <button
                  type="button"
                  onClick={() => void retry(current)}
                  disabled={retryingEventId !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-[#1a1f6e] hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/30 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <RotateCw size={14} aria-hidden="true" className={retryingEventId === current.eventId ? 'animate-spin' : ''} />
                  {retryingEventId === current.eventId ? 'Retrying…' : 'Retry event'}
                </button>
              ) : <p className="text-xs text-slate-500">Retry is available to Operations only.</p>)}
              {current.status === 'FAILED' && !deliveryEnabled && <p className="text-xs text-slate-500">Delivery disabled</p>}
              <p className="flex items-center gap-1.5 text-xs text-slate-500"><Gauge size={14} aria-hidden="true" />Distance is a route estimate, not distance actually driven.</p>
            </div>
          )}
          <div className="flex shrink-0 justify-end border-t border-slate-200 bg-white px-4 py-3">
            <button type="button" onClick={() => setSelected(null)} className="h-10 rounded-lg border border-slate-300 bg-white px-5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/30">Close</button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
