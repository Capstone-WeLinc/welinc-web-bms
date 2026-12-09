import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { AlertTriangle, Gauge, RefreshCw, RotateCw } from 'lucide-react';
import PageHeader from '../../components/pageheader/Pageheader';
import { api } from '../../lib/api';
import { toast } from '../../lib/toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/Select';
import TablePagination from '../../components/ui/TablePagination';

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

type FlowEListResponse = {
  items: FlowEOutboxItem[];
  deliveryEnabled: boolean;
};

type FleetVehicle = {
  id: string;
  plateNumber?: string | null;
  plate?: string | null;
  alias?: string | null;
  brand?: string | null;
  make?: string | null;
  model?: string | null;
  type?: string | null;
};

const statusClass: Record<FlowEStatus, string> = {
  BLOCKED: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  PENDING: 'bg-blue-50 text-blue-800 ring-blue-600/20',
  DELIVERED: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
  FAILED: 'bg-rose-50 text-rose-800 ring-rose-600/20',
};

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function vehicleIdFromNavigationState(state: unknown) {
  if (typeof state !== 'object' || state === null || !('vehicleId' in state)) return '';
  return typeof state.vehicleId === 'string' ? state.vehicleId : '';
}

function errorMessage(error: unknown, fallback: string) {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = (error as { response?: { data?: { message?: unknown } } }).response;
    if (typeof response?.data?.message === 'string') return response.data.message.replace(/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/gi, 'vehicle');
  }
  return fallback;
}

function vehicleLabel(vehicle: FleetVehicle) {
  const plate = vehicle.plateNumber?.trim() || vehicle.plate?.trim();
  const name = vehicle.alias?.trim() || [vehicle.brand || vehicle.make, vehicle.model].filter(Boolean).join(' ').trim();
  if (plate && name && name.toLowerCase() !== plate.toLowerCase()) return `${plate} · ${name}`;
  return plate || name || 'Unnamed vehicle';
}

function vehicleKeywords(vehicle: FleetVehicle) {
  return [vehicleLabel(vehicle), vehicle.plateNumber, vehicle.plate, vehicle.alias, vehicle.brand, vehicle.make, vehicle.model, vehicle.type]
    .filter((value): value is string => Boolean(value))
    .join(' ');
}

function formatTimestamp(value: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Invalid date';
  return new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Manila',
  }).format(date);
}

function formatDistance(value: number | string | null) {
  if (value === null) return '—';
  const distance = Number(value);
  return Number.isFinite(distance) ? `${distance.toFixed(3)} km` : 'Invalid distance';
}

export default function VmmsUtilization() {
  const location = useLocation();
  const [items, setItems] = useState<FlowEOutboxItem[]>([]);
  const [vehicles, setVehicles] = useState<FleetVehicle[]>([]);
  const [deliveryEnabled, setDeliveryEnabled] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [vehiclesLoading, setVehiclesLoading] = useState(true);
  const [vehiclesError, setVehiclesError] = useState('');
  const [selectedVehicleId, setSelectedVehicleId] = useState(() => vehicleIdFromNavigationState(location.state));
  const [month, setMonth] = useState(currentMonth);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [formError, setFormError] = useState('');
  const [generating, setGenerating] = useState(false);
  const [retryingEventId, setRetryingEventId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const { data } = await api.get<FlowEListResponse>('/admin/vmms-utilization');
      if (!Array.isArray(data.items) || typeof data.deliveryEnabled !== 'boolean') {
        throw new Error('Unexpected Flow E status response');
      }
      setItems(data.items);
      setDeliveryEnabled(data.deliveryEnabled);
    } catch (error: unknown) {
      setLoadError(errorMessage(error, 'Flow E summaries could not be loaded. Retry the request.'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadVehicles = useCallback(async () => {
    setVehiclesLoading(true);
    setVehiclesError('');
    try {
      const { data } = await api.get<FleetVehicle[]>('/bms/config/vehicles');
      if (!Array.isArray(data)) throw new Error('Unexpected vehicle list response');
      setVehicles(data.filter((vehicle) => typeof vehicle.id === 'string' && vehicle.id.length > 0 && vehicleLabel(vehicle) !== 'Unnamed vehicle'));
    } catch (error: unknown) {
      setVehiclesError(errorMessage(error, 'Vehicle list could not be loaded. Refresh and try again.'));
    } finally {
      setVehiclesLoading(false);
    }
  }, []);

  const reload = useCallback(async () => {
    await Promise.all([load(), loadVehicles()]);
  }, [load, loadVehicles]);

  useEffect(() => { void reload(); }, [reload]);

  const generate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');
    if (!vehicles.some((vehicle) => vehicle.id === selectedVehicleId)) {
      setFormError('Choose a vehicle by name or plate number.');
      return;
    }
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      setFormError('Choose a reporting month.');
      return;
    }

    const [year, monthNumber] = month.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    const periodStart = `${month}-01`;
    const periodEnd = `${month}-${String(lastDay).padStart(2, '0')}`;

    setGenerating(true);
    try {
      const { data } = await api.post<FlowEOutboxItem>('/admin/vmms-utilization/generate', {
        vmmsVehicleId: selectedVehicleId,
        periodStart,
        periodEnd,
      });
      toast.success(`Saved summary revision ${data.revision}.`);
      setPage(1);
      await load();
    } catch (error: unknown) {
      setFormError(errorMessage(error, 'Summary generation failed. Check the vehicle, month, and service status.'));
    } finally {
      setGenerating(false);
    }
  };

  const retry = async (item: FlowEOutboxItem) => {
    if (!deliveryEnabled || item.status !== 'FAILED') return;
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

  const vehicleLabels = new Map(vehicles.map((vehicle) => [vehicle.id, vehicleLabel(vehicle)] as const));
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleItems = items.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Gauge}
        title="UTILIZATION SUMMARIES"
        subtitle="Review monthly completed-trip summaries prepared for VMMS."
        action={
          <button
            type="button"
            onClick={() => void reload()}
            disabled={loading || vehiclesLoading}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/30 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw size={16} aria-hidden="true" className={loading || vehiclesLoading ? 'animate-spin' : ''} />
            Refresh
          </button>
        }
      />

      <div
        role="status"
        className={`flex items-start gap-3 rounded-xl border p-4 text-sm ${
          deliveryEnabled
            ? 'border-amber-200 bg-amber-50 text-amber-900'
            : 'border-slate-200 bg-white text-slate-700'
        }`}
      >
        <AlertTriangle size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
        <p>
          {deliveryEnabled === null
            ? 'Checking Flow E delivery configuration…'
            : deliveryEnabled
              ? 'Flow E delivery is enabled. Generating a summary may queue it for VMMS.'
              : 'Flow E delivery is disabled. Generated summaries are retained locally and are not sent to VMMS.'}
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-slate-900">Generate monthly summary</h2>
          <p className="mt-1 text-sm text-slate-600">
            Select a vehicle by name or plate number and a full calendar month in Asia/Manila. Distance is a route estimate, not distance actually driven.
          </p>
        </div>
        <form onSubmit={(event) => void generate(event)} className="grid gap-4 md:grid-cols-[minmax(0,1fr)_220px_auto] md:items-end">
          <div className="block text-sm font-medium text-slate-700">
            <span id="flow-e-vehicle-label">Vehicles</span>
            <Select value={selectedVehicleId} onValueChange={setSelectedVehicleId} disabled={vehiclesLoading || Boolean(vehiclesError) || vehicles.length === 0}>
              <SelectTrigger aria-labelledby="flow-e-vehicle-label" className="mt-1.5 h-11 rounded-lg border-slate-300 px-3 shadow-none">
                <SelectValue placeholder={vehiclesLoading ? 'Loading vehicles…' : 'Search by plate or vehicle name'} />
              </SelectTrigger>
              <SelectContent emptyMessage="No vehicles match that name or plate number.">
                {vehicles.map((vehicle) => (
                  <SelectItem key={vehicle.id} value={vehicle.id} textValue={vehicleLabel(vehicle)} keywords={vehicleKeywords(vehicle)}>
                    {vehicleLabel(vehicle)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <label className="block text-sm font-medium text-slate-700">
            Reporting month
            <input
              type="month"
              value={month}
              onChange={(event) => setMonth(event.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#1a1f6e] focus:ring-2 focus:ring-[#1a1f6e]/15"
            />
          </label>
          <button
            type="submit"
            disabled={generating || deliveryEnabled === null || vehiclesLoading || Boolean(vehiclesError) || vehicles.length === 0}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#1a1f6e] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#111652] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/40 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Gauge size={16} aria-hidden="true" />
            {generating ? 'Generating…' : 'Generate summary'}
          </button>
        </form>
        {vehiclesError && <p role="alert" className="mt-3 text-sm font-medium text-rose-700">{vehiclesError}</p>}
        {!vehiclesLoading && !vehiclesError && vehicles.length === 0 && <p className="mt-3 text-sm text-slate-600">No vehicles are available to select.</p>}
        {formError && <p role="alert" className="mt-3 text-sm font-medium text-rose-700">{formError}</p>}
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Summary outbox</h2>
            <p className="mt-0.5 text-sm text-slate-600">Most recent 100 revisions.</p>
          </div>
          <span className="text-sm tabular-nums text-slate-500">{items.length} records</span>
        </div>

        {loadError ? (
          <div role="alert" className="flex min-h-56 flex-col items-center justify-center px-5 text-center">
            <p className="text-sm font-medium text-rose-700">{loadError}</p>
            <button type="button" onClick={() => void load()} className="mt-3 rounded-lg bg-[#1a1f6e] px-4 py-2 text-sm font-medium text-white">
              Retry loading
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1500px] text-left text-sm">
              <thead className="bg-[#1a1f6e] text-xs uppercase tracking-wide text-white">
                <tr>
                  {['Summary', 'Vehicles', 'Period', 'Trips', 'Distance estimate', 'Status', 'Block reason', 'Attempts', 'Last response', 'Next attempt', 'Delivered', 'Action'].map((heading) => (
                    <th key={heading} scope="col" className="whitespace-nowrap px-3 py-3 font-semibold">{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && items.length === 0 ? (
                  <tr><td colSpan={12} className="px-4 py-14 text-center text-slate-500">Loading summaries…</td></tr>
                ) : items.length === 0 ? (
                  <tr><td colSpan={12} className="px-4 py-14 text-center text-slate-500">No Flow E summaries yet.</td></tr>
                ) : visibleItems.map((item) => (
                  <tr key={item.eventId} className="align-top transition-colors hover:bg-slate-50/70">
                    <td className="max-w-[220px] px-3 py-3">
                      <p className="text-xs font-semibold text-slate-800">Monthly summary</p>
                      <p className="mt-1 text-xs text-slate-500">Revision {item.revision}</p>
                    </td>
                    <td className="max-w-[220px] truncate px-3 py-3 text-xs text-slate-700" title={vehicleLabels.get(item.vmmsVehicleId)}>
                      {vehicleLabels.get(item.vmmsVehicleId) ?? 'Vehicle not in current fleet'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-slate-700">{item.periodStart} – {item.periodEnd}</td>
                    <td className="px-3 py-3 tabular-nums text-slate-700">{item.completedTripCount}</td>
                    <td className="whitespace-nowrap px-3 py-3 tabular-nums text-slate-700">{formatDistance(item.totalDistanceKm)}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${statusClass[item.status]}`}>
                        {item.status}
                      </span>
                      {item.status === 'DELIVERED' && <p className="mt-1 max-w-[150px] text-xs text-slate-500">VMMS accepted; no maintenance approval implied.</p>}
                    </td>
                    <td className="max-w-[180px] break-words px-3 py-3 text-xs text-slate-700">{item.blockReason ?? '—'}</td>
                    <td className="px-3 py-3 tabular-nums text-slate-700">{item.attempts}</td>
                    <td className="max-w-[220px] px-3 py-3 text-xs text-slate-700">
                      {item.lastStatusCode ?? '—'}
                      {item.lastError && <p className="mt-1 break-words text-slate-500">{item.lastError.replace(/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/gi, 'vehicle')}</p>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-700">{formatTimestamp(item.nextAttemptAt)}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-700">{formatTimestamp(item.deliveredAt)}</td>
                    <td className="px-3 py-3">
                      {item.status === 'FAILED' && deliveryEnabled && (
                        <button
                          type="button"
                          onClick={() => void retry(item)}
                          disabled={retryingEventId !== null}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#1a1f6e] hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/30 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <RotateCw size={14} aria-hidden="true" className={retryingEventId === item.eventId ? 'animate-spin' : ''} />
                          {retryingEventId === item.eventId ? 'Retrying…' : 'Retry event'}
                        </button>
                      )}
                      {item.status === 'FAILED' && !deliveryEnabled && <span className="text-xs text-slate-500">Delivery disabled</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loadError && (
          <TablePagination
            page={page}
            totalPages={totalPages}
            totalItems={items.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
          />
        )}
      </section>
    </div>
  );
}
