import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../../components/ui/Dropdown';
import { RepairFlag } from '../../components/shared/Repairs';
import { useAffectedRepairs } from '../../lib/repairs';
import type { ApiCrew, ApiVehicle, ApiSchedule, ApiJobOrder } from '../../lib/api-shapes';
import { FilterChoice, FilterPanel, FilterSection } from '../../components/ui/FilterPanel';
import DatePicker from '../../components/ui/DatePicker';
import ModalHeader from '../../components/ui/ModalHeader';
import TotalRow from '../../components/shared/TotalRow';
import TablePagination from '../../components/ui/TablePagination';
import PageHeader from '../../components/pageheader/Pageheader';
import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Eye,
  Download,
  MoreVertical,
  ClipboardList,
  Clock3,
  CheckCircle2,
  TriangleAlert,
} from 'lucide-react';
import { BookingCostSummary } from '../../components/booking/CostSummary';
import { buildCostLines, loadMaterialPrices } from '../../components/booking/costLines';
import { toast } from '../../lib/toast';
import { exportReportPdf } from '../../lib/documents/reportExport';
import { useApp } from '../../contexts/AppContext';
import { buildJobOrderPdf, deduplicateAddress, formatJobOrderDate, formatJobOrderTime, loadJobOrderLogo } from '../../lib/documents/jobOrderDocument';
import { api } from '../../lib/api';
import { PreTripInspectionReview } from '../../components/operations/PreTripInspectionReview';
import { PostTripVehicleHold } from '../../components/operations/PostTripVehicleHold';
import { formatPhoneLocal } from '../../lib/phone';
import { withPostService } from '../../lib/job-order';
import { usePagedList } from '../../lib/paged-list';
import { highlightClass, scrollToRow, useRecordTarget } from '../../lib/record-target';
import type { JobOrder, ScheduleEntry, Booking } from '../../lib/types';
import StatusBadge from '../../components/shared/StatusBadge';
import KPICard from '../../components/shared/KpiCard';
import {
  Dialog,
  DialogContent,
} from '../../components/ui/Dialog';
import { useCrewLeaveConflicts } from '../../hooks/useCrewLeaveConflicts';
import { useVmmsImpactMap } from '../../lib/vmms-impacts';


function toPesoString(n: number | string | null | undefined): string {
  if (n === null || n === undefined || n === '') return '₱0.00';
  const num = typeof n === 'string' ? Number(n.replace(/[^0-9.-]/g, '')) : n;
  return `₱${num.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function toNumber(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  const n = typeof value === 'number' ? value : Number(String(value).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function toTextList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(item => String(item)).filter(Boolean);
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.map(item => String(item)).filter(Boolean);
    } catch {
      return value.split(',').map(item => item.trim()).filter(Boolean);
    }
  }
  return [];
}

function isUnprocessedPaymentStatus(status?: string | null): boolean {
  const normalized = status?.trim().toLowerCase();
  return !normalized || ['pending', 'unknown', 'unclassified', 'not classified', 'unprocessed', 'not processed'].includes(normalized);
}

const looksLikeRecordId = (value: unknown) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value ?? '').trim());
const collapseSpaces = (value: string) => value.replace(/\s+/g, ' ').trim();

function normalizeJobOrderStatus(status: string): string {
  const normalized = status.trim().toLowerCase();
  if (normalized === 'distributed') return 'Distributed';
  if (normalized === 'assigned') return 'Assigned';
  return 'Pending';
}

export default function OperationsJobOrder() {
  const navigate = useNavigate();
  const [schedules, setSchedules] = useState<ScheduleEntry[]>([]);
  const [vehicles, setVehicles] = useState<ApiVehicle[]>([]);
  const [drivers, setDrivers] = useState<ApiCrew[]>([]);
  const [helpers, setHelpers] = useState<ApiCrew[]>([]);
  const { user } = useApp();
  const [search, setSearch] = useState('');
  const [serviceDateFilter, setServiceDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Pending' | 'Distributed'>('All');
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);
  const [viewJobOrder, setViewJobOrder] = useState<JobOrder | null>(null);
  const { crewConflicts } = useCrewLeaveConflicts();

  // Spec bms/0042: one page at a time from the server, with the search, status and service-date filters.
  // Each row carries its booking; its amount and payment status come from its own post-service record.
  const list = usePagedList<ApiJobOrder & { booking?: Booking }, { total: number; pending: number; distributed: number }>(
    '/job-order/page', { status: statusFilter, search, date: serviceDateFilter }, currentPage, rowsPerPage, { total: 0, pending: 0, distributed: 0 },
    () => toast.error('Failed to load job orders'),
  );
  const { impacts: vmmsImpacts, error: vmmsImpactsError } = useVmmsImpactMap(
    list.items.flatMap((item) => item.booking?.id ? [item.booking.id] : []),
  );
  const [jobOrders, setJobOrders] = useState<(JobOrder & { booking?: Booking })[]>([]);
  const [listLoaded, setListLoaded] = useState(false);
  const [lookupsLoaded, setLookupsLoaded] = useState(false);
  const loading = !listLoaded || !lookupsLoaded;
  // A notification names its booking (spec bms/0021): list its job order and highlight the row, without opening it
  const [highlight, setHighlight] = useState('');
  useRecordTarget(({ record, recordNo }) => {
    if (!record || !recordNo) return;
    setViewJobOrder(null);
    setStatusFilter('All');
    setServiceDateFilter('');
    setSearch(recordNo);
    setCurrentPage(1);
    setHighlight(record);
  });
  useEffect(() => {
    let current = true;
    withPostService(list.items).then((rows) => {
      if (!current) return;
      setJobOrders(rows);
      setListLoaded(true);
    });
    return () => { current = false; };
  }, [list.items]);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      api.get<ScheduleEntry[]>('/job-order/assigned-bookings'),
      api.get<ApiVehicle[]>('/bms/config/vehicles'),
      api.get<ApiCrew[]>('/bms/config/drivers'),
      api.get<ApiCrew[]>('/bms/config/helpers'),
    ])
      .then(([sRes, vRes, dRes, hRes]) => {
        if (mounted) {
          setSchedules(sRes.data ?? []);
          setVehicles(vRes.data ?? []);
          setDrivers(dRes.data ?? []);
          setHelpers(hRes.data ?? []);
        }
      })
      .catch(() => {
        if (mounted) toast.error('Failed to load job orders');
      })
      .finally(() => {
        if (mounted) setLookupsLoaded(true);
      });
    return () => { mounted = false; };
  }, []);

  /** Every job order the search, status and service-date filters match, with its booking and payment. */
  async function allFiltered() {
    const { data } = await api.get<{ items: (ApiJobOrder & { booking?: Booking })[] }>('/job-order/page', { params: { status: statusFilter, search, date: serviceDateFilter, page: 1, pageSize: 'all' } });
    return withPostService(data.items);
  }

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, serviceDateFilter]);

  const totalPages = Math.max(1, Math.ceil(list.total / rowsPerPage));
  const safePage = list.page;
  const { repairs } = useAffectedRepairs();
  const paginated = jobOrders;
  const affectedTripCount = new Set(crewConflicts.map((conflict) => conflict.bookingUuid)).size;

  function getScheduleForJobOrder(jobOrder: JobOrder) {
    return schedules.find(schedule => schedule.bookingId === jobOrder.bookingId);
  }

  function getBookingForJobOrder(jobOrder: JobOrder) {
    return (jobOrder as JobOrder & { booking?: Booking }).booking;
  }

  function getCrewConflicts(jobOrder: JobOrder) {
    const bookingUuid = getBookingForJobOrder(jobOrder)?.id || getScheduleForJobOrder(jobOrder)?.id;
    return bookingUuid ? crewConflicts.filter((conflict) => conflict.bookingUuid === bookingUuid) : [];
  }

  function getVehicleLabel(schedule?: ScheduleEntry) {
    const scheduleData = schedule as ApiSchedule;
    const assignedVehicle = scheduleData?.vehicle || scheduleData?.assignedVehicle;
    if (!schedule?.vehicleId && !assignedVehicle) return '-';
    const vehicle = vehicles.find(item => item.id === schedule?.vehicleId);
    if (vehicle) return `${vehicle.plateNumber || vehicle.plate || schedule.vehicleId} — ${vehicle.alias || vehicle.model || ''}`;
    if (assignedVehicle) return `${assignedVehicle.plateNumber || assignedVehicle.plate || schedule?.vehicleId || '-'} — ${assignedVehicle.alias || assignedVehicle.model || ''}`;
    return String(schedule?.vehicleId || '-');
  }

  function getDriverLabel(schedule?: ScheduleEntry) {
    const scheduleData = schedule as ApiSchedule;
    const assignedDriver = scheduleData?.assignedDriver || scheduleData?.driver;
    if (!schedule?.driverId && !assignedDriver) return '-';
    const driver = drivers.find(item => item.id === schedule?.driverId);
    return driver?.fullName || driver?.name || assignedDriver?.fullName || assignedDriver?.name || String(schedule?.driverId || '-');
  }

  function getJobOrderDetails(jobOrder: JobOrder) {
    const schedule = getScheduleForJobOrder(jobOrder);
    const booking = getBookingForJobOrder(jobOrder);
    const jobOrderData = jobOrder as ApiJobOrder;
    const scheduleData = schedule as (ApiSchedule) | undefined;
    const assignedVehicle = scheduleData?.vehicle || scheduleData?.assignedVehicle || jobOrderData.vehicle || jobOrderData.assignedVehicle;
    const vehicle = schedule?.vehicleId ? vehicles.find(item => item.id === schedule.vehicleId) : undefined;
    const assignedDriver = scheduleData?.assignedDriver || scheduleData?.driver || jobOrderData.assignedDriver || jobOrderData.driver;
    const assignedHelpers = Array.isArray(scheduleData?.assignedHelpers) ? scheduleData.assignedHelpers : Array.isArray(jobOrderData.helpers) ? jobOrderData.helpers : [];
    const helperIds = toTextList(schedule?.helperIds || jobOrderData.helperIds);
    const helperNames = helperIds.map(id => {
      const helper = assignedHelpers.find((item: ApiCrew) => item.id === id)
        || helpers.find((item: ApiCrew) => item.id === id);
      return helper?.fullName || helper?.name || (looksLikeRecordId(id) ? 'Name unavailable' : id);
    });
    const vehicleRecord = vehicle || assignedVehicle;
    const savedTruck = String(jobOrder.truck ?? '').trim();
    const vehiclePlate = vehicleRecord?.plateNumber || vehicleRecord?.plate || (savedTruck && savedTruck !== '-' && !looksLikeRecordId(savedTruck) ? savedTruck : 'Not set');
    const driverName = assignedDriver?.fullName || assignedDriver?.name || schedule?.assignedDriverName || getDriverLabel(schedule);
    const itemDetails = booking?.itemDetails?.trim();
    const estimatedItems = booking?.estimatedItems ? `${booking.estimatedItems} pcs` : '';
    const totalAmount = toNumber(jobOrder.totalAmount) || toNumber(booking?.amount);
    const cashPaid = toNumber(booking?.amountCashCod);
    const onlinePaid = toNumber(booking?.amountOnline);
    const paymentMethod = String(booking?.paymentMethod || booking?.requestedPaymentMethod || jobOrderData.paymentMethod || '').trim();
    const isCashPayment = ['cash', 'cod', 'cash on delivery'].includes(paymentMethod.toLowerCase());
    const methodAmount = isCashPayment ? totalAmount : Math.max(onlinePaid, cashPaid);
    const recordedPaidAmount = cashPaid + onlinePaid;
    const amountDue = recordedPaidAmount > 0 ? Math.max(0, totalAmount - recordedPaidAmount) : totalAmount;
    return {
      jobOrder,
      schedule,
      booking,
      date: schedule?.date || booking?.date || jobOrderData.date || jobOrder.serviceDate || '-',
      pickupTime: schedule?.pickupTime || booking?.preferredTime || jobOrderData.preferredTime || '-',
      dispatchTime: schedule?.dispatchTime || scheduleData?.time || jobOrderData.time || '-',
      client: collapseSpaces(String(booking?.fullName || booking?.client || jobOrderData.client || jobOrder.client || '')),
      contact: booking?.contact || jobOrderData.contact || '-',
      pickupAddress: booking?.pickupAddress || jobOrderData.pickupAddress || schedule?.origin || '-',
      dropOffAddress: booking?.deliveryAddress || jobOrderData.deliveryAddress || schedule?.destination || '-',
      specialInstructions: booking?.specialInstructions || jobOrderData.specialInstructions || 'None',
      protectiveMaterials: toTextList(booking?.protectiveMaterials || jobOrderData.protectiveMaterials),
      pickupLandmark: booking?.pickupLandmark?.trim() || undefined,
      dropOffLandmark: booking?.deliveryLandmark?.trim() || undefined,
      service: booking?.serviceType || booking?.service || '-',
      items: [estimatedItems, itemDetails].filter(Boolean).join(' - ') || '-',
      permitRequired: Boolean(booking?.permitRequired ?? schedule?.permitRequired),
      insurance: booking ? (booking.hasInsurance ? 'Yes' : 'No') : 'Not set',
      vehiclePlate,
      vehicleModel: vehicleRecord?.model || vehicleRecord?.alias || '',
      garage: schedule?.garage || booking?.garage || vehicleRecord?.garage || '',
      driver: !driverName || driverName === '-' || looksLikeRecordId(driverName) ? 'Not set' : driverName,
      helpers: helperNames,
      totalAmount,
      cashPaid: isCashPayment ? methodAmount : cashPaid,
      onlinePaid: isCashPayment ? 0 : methodAmount,
      paidAmount: recordedPaidAmount,
      amountDue,
      paymentMethod: paymentMethod || 'Not set',
      isCashPayment,
      paymentStatus: jobOrder.paymentStatus || booking?.paymentStatus || jobOrderData.paymentStatus || 'Pending',
      status: normalizeJobOrderStatus(String(jobOrder.status || '')),
    };
  }

  /** The job orders currently shown (search, status and service-date filters applied), as a PDF report. */
  async function exportPdf() {
    const filtered = await allFiltered().catch(() => null);
    if (!filtered) {
      toast.error('Unable to export the job order report.');
      return;
    }
    if (!filtered.length) {
      toast.error('There are no job orders to export.');
      return;
    }
    const rows = filtered.map((jo) => {
      const schedule = getScheduleForJobOrder(jo);
      const booking = getBookingForJobOrder(jo);
      const driverLabel = getDriverLabel(schedule);
      const payment = jo.paymentStatus || booking?.paymentStatus;
      return {
        jobOrderNo: jo.jobOrderNo || '-',
        bookingNo: jo.bookingNo ?? '-',
        client: jo.client || '-',
        date: schedule?.date || booking?.date || jo.serviceDate || '-',
        truck: jo.truck && jo.truck !== '-' ? jo.truck : getVehicleLabel(schedule),
        driver: driverLabel !== '-' ? driverLabel : jo.team || '-',
        reassignment: getCrewConflicts(jo).length > 0 ? 'Required' : '-',
        amount: toNumber(toNumber(jo.totalAmount) > 0 ? jo.totalAmount : booking?.amount ?? jo.totalAmount),
        payment: isUnprocessedPaymentStatus(payment) ? '-' : payment || 'Pending',
        status: normalizeJobOrderStatus(jo.status),
      };
    });
    try {
      await exportReportPdf({
        reportName: 'Job Order Report',
        fileStem: 'job-order-report',
        period: serviceDateFilter ? `Service date: ${serviceDateFilter}` : 'All job orders',
        filters: [
          { label: 'Status', value: statusFilter === 'All' ? 'All statuses' : statusFilter },
          ...(search.trim() ? [{ label: 'Search', value: search.trim() }] : []),
          ...(serviceDateFilter ? [{ label: 'Service date', value: serviceDateFilter }] : []),
        ],
        generatedBy: user?.fullName || 'Operations',
        generatedAt: new Date(),
        landscape: true,
        sections: [{
          kind: 'table',
          title: 'Job orders',
          note: `${rows.length} ${rows.length === 1 ? 'job order' : 'job orders'}`,
          columns: [
            { header: 'Job order no.', key: 'jobOrderNo' },
            { header: 'Booking no.', key: 'bookingNo' },
            { header: 'Client', key: 'client' },
            { header: 'Date', key: 'date' },
            { header: 'Truck', key: 'truck' },
            { header: 'Driver', key: 'driver' },
            { header: 'Reassignment', key: 'reassignment' },
            { header: 'Total amount', key: 'amount', format: 'peso' },
            { header: 'Payment', key: 'payment' },
            { header: 'Status', key: 'status' },
          ],
          rows,
          totals: { amount: rows.reduce((sum, row) => sum + Math.round(row.amount * 100), 0) / 100 },
        }],
      });
      toast.success('Job order report downloaded.');
    } catch (error) {
      console.error('Failed to export job orders', error);
      toast.error('Unable to export the job order report.');
    }
  }

  async function handleDownload(jo: JobOrder) {
    if (getCrewConflicts(jo).length > 0) {
      toast.error('Reassign the crew in Scheduling before downloading this Job Order.');
      return;
    }
    try {
      const details = getJobOrderDetails(jo);
      const jobOrderNo = jo.jobOrderNo || 'Job Order';
      const [logo, materialPrices] = await Promise.all([loadJobOrderLogo(), loadMaterialPrices()]);
      const doc = buildJobOrderPdf({
        logo,
        jobOrderNo,
        bookingNo: jo.bookingNo ?? '-',
        date: formatJobOrderDate(details.date),
        pickupTime: formatJobOrderTime(details.pickupTime),
        dispatchTime: formatJobOrderTime(details.dispatchTime),
        vehiclePlate: details.vehiclePlate,
        vehicleModel: details.vehicleModel,
        garage: details.garage,
        driver: details.driver,
        helpers: details.helpers,
        pickupAddress: deduplicateAddress(details.pickupAddress),
        pickupLandmark: details.pickupLandmark,
        dropOffAddress: deduplicateAddress(details.dropOffAddress),
        dropOffLandmark: details.dropOffLandmark,
        client: details.client,
        contact: details.contact,
        service: details.service,
        items: details.items,
        specialInstructions: details.specialInstructions,
        permitRequired: details.permitRequired,
        costLines: details.booking
          ? buildCostLines(details.booking, details.totalAmount, materialPrices)
          : details.protectiveMaterials.map(label => ({ label, value: 'Not listed', muted: true })),
        paymentMethod: details.paymentMethod,
        paymentStatus: isUnprocessedPaymentStatus(details.paymentStatus) ? 'Not set' : details.paymentStatus,
        isCashPayment: details.isCashPayment,
        totalAmount: details.totalAmount,
        amountDue: details.amountDue,
      });
      doc.save(`${jobOrderNo}.pdf`);
    } catch (error) {
      console.error('Failed to download job order', error);
      toast.error('Unable to download job order');
    }
  }

  /** Same branded workbook as the Reports exports: a Summary sheet, then the job orders on their own sheet. */
  return (
    <div className="space-y-6">
      <PageHeader
        icon={ClipboardList}
        title="JOB ORDER"
        subtitle={<>Manage job <span className="font-medium text-[#d4a72c]">orders for scheduled bookings</span>.</>}
        subtitleClassName="mt-1 text-sm text-slate-500"
      />

      {affectedTripCount > 0 && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-900">
          <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              {affectedTripCount} scheduled trip(s) need reassignment.
            </p>
            <p className="mt-1 text-sm">
              Approved leave or emergency leave conflicts with the assigned crew. Affected Job Orders are flagged below; resolve them in Scheduling before downloading.
            </p>
          </div>
        </div>
      )}

      {/* Compact cards: 260px each, left-aligned, 16px apart, wrapping on small screens. */}
      <div className="flex flex-wrap gap-4">
        <div className="w-[260px] max-w-full"><KPICard label="Total Job Orders" value={list.counts.total} icon={ClipboardList} iconColor="#1a1f6e" variant="dashboard-compact" /></div>
        <div className="w-[260px] max-w-full"><KPICard label="Pending" value={list.counts.pending} icon={Clock3} iconColor="#f59e0b" variant="dashboard-compact" /></div>
        <div className="w-[260px] max-w-full"><KPICard label="Distributed" value={list.counts.distributed} icon={CheckCircle2} iconColor="#10b981" variant="dashboard-compact" /></div>
      </div>

      {/* Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-b-0 border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search booking no. and client..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#0a0f2e]/20"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="job-order-service-date" className="text-sm font-medium text-slate-600 dark:text-slate-300">Service date</label>
            <DatePicker
              id="job-order-service-date"
              value={serviceDateFilter}
              onChange={setServiceDateFilter}
              placeholder="All dates"
              className="w-[190px]"
              popover
            />
            {serviceDateFilter && (
              <button
                type="button"
                onClick={() => setServiceDateFilter('')}
                className="h-11 rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                Clear date
              </button>
            )}
            <FilterPanel activeCount={statusFilter !== 'All' ? 1 : 0} onClear={() => setStatusFilter('All')}><FilterSection title="Status"><FilterChoice options={['All', 'Pending', 'Distributed'] as const} value={statusFilter} onChange={setStatusFilter} ariaLabel="Filter by status" /></FilterSection></FilterPanel>
            <button type="button" onClick={() => { void exportPdf(); }} className="inline-flex h-11 w-fit items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/30">
              PDF
              <Download className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
      </div>

      {vmmsImpactsError && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">VMMMS impact flags could not be refreshed. Reload the page before relying on Job Order status.</p>}

      {/* Table */}
      <div className="!mt-0 rounded-none border border-slate-200 bg-white shadow-sm overflow-hidden dark:border-slate-700 dark:bg-slate-800">
        <div className="overflow-x-auto">
          <table className="min-w-[1100px] w-full table-auto text-sm">
            <thead className="bg-[#1a1f6e]">
              <tr>
                {['JOB ORDER NO.', 'BOOKING NO.', 'CLIENT', 'DATE', 'TRUCK', 'DRIVER', 'TOTAL AMOUNT', 'PAYMENT', 'STATUS', 'ACTIONS'].map((col) => (
                  <th key={col} className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-white">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr><td colSpan={10} className="px-3 py-12 text-center text-slate-400">Loading...</td></tr>
              ) : paginated.length === 0 ? (
                <tr><td colSpan={10} className="px-3 py-12 text-center text-slate-400">No job orders found.</td></tr>
              ) : (
                paginated.map((jo) => {
                  const schedule = getScheduleForJobOrder(jo);
                  const booking = getBookingForJobOrder(jo);
                  const driverLabel = getDriverLabel(schedule);
                  const conflicts = getCrewConflicts(jo);
                  return (
                  <tr key={jo.id} ref={jo.booking?.id === highlight ? scrollToRow : undefined} aria-current={jo.booking?.id === highlight || undefined} className={`transition-colors ${jo.booking?.id === highlight ? highlightClass : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'}`}>
                    <td className="px-3 py-2 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">{jo.jobOrderNo || '—'}</td>
                    <td className="px-3 py-2 font-mono font-medium text-slate-900 dark:text-slate-300 whitespace-nowrap">{jo.bookingNo ?? '-'}</td>
                    <td className="px-3 py-2 text-slate-900 dark:text-slate-300">{jo.client}</td>
                    <td className="px-3 py-2 text-slate-900 dark:text-slate-300 whitespace-nowrap">{schedule?.date || booking?.date || jo.serviceDate}</td>
                    <td className="px-3 py-2 text-slate-900 dark:text-slate-300 whitespace-nowrap">{jo.truck && jo.truck !== '-' ? jo.truck : getVehicleLabel(schedule)}</td>
                    <td className="px-3 py-2 text-slate-900 dark:text-slate-300 whitespace-nowrap">{driverLabel !== '-' ? driverLabel : jo.team || '-'}</td>
                    <td className="px-3 py-2 font-semibold text-slate-900 dark:text-white whitespace-nowrap">{toPesoString(toNumber(jo.totalAmount) > 0 ? jo.totalAmount : booking?.amount ?? jo.totalAmount)}</td>
                    <td className="px-3 py-2">{isUnprocessedPaymentStatus(jo.paymentStatus || booking?.paymentStatus) ? '-' : <StatusBadge status={jo.paymentStatus || booking?.paymentStatus || 'Pending'} variant="job-order-payment" />}</td>
                    <td className="px-3 py-2">
                      <div className="space-y-1">
                        <StatusBadge status={normalizeJobOrderStatus(jo.status)} variant="job-order-status" />
                        {conflicts.length > 0 && <span
                          title={conflicts.map((conflict) => `${conflict.crewName} (${conflict.crewType === 'HELPER' ? 'Helper' : 'Driver'}) · ${conflict.serviceDate}`).join('\n')}
                          className="block w-fit whitespace-nowrap rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700"
                        >
                          Reassignment required
                        </span>}
                        {booking?.id && vmmsImpacts[booking.id] && <span title={vmmsImpacts[booking.id].reason} className="block w-fit whitespace-nowrap rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-900">Needs Reschedule</span>}
                        <RepairFlag trip={booking?.id ? repairs[booking.id] : undefined} />
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button type="button" aria-label={`Actions for job order ${jo.jobOrderNo || jo.bookingNo || ''}`} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-900 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/20">
                            <MoreVertical size={16} aria-hidden="true" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-auto min-w-0 border border-slate-200 bg-white shadow-lg">
                          <DropdownMenuItem onClick={() => setViewJobOrder(jo)} className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                            <Eye size={14} aria-hidden="true" /> View
                          </DropdownMenuItem>
                          <DropdownMenuItem disabled={conflicts.length > 0} title={conflicts.length > 0 ? 'Reassign crew before downloading' : undefined} onClick={() => handleDownload(jo)} className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                            <Download size={14} aria-hidden="true" /> Download PDF
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <TablePagination page={safePage} totalPages={totalPages} totalItems={list.total} pageSize={rowsPerPage} onPageChange={setCurrentPage} onPageSizeChange={size => { setRowsPerPage(size); setCurrentPage(1); }} />
      </div>

      {/* View Dialog */}
      <Dialog open={!!viewJobOrder} onOpenChange={() => setViewJobOrder(null)}>
        <DialogContent hideCloseButton aria-describedby={undefined} className="w-[calc(100%-2rem)] max-h-[calc(100dvh-2rem)] max-w-[680px] overflow-y-auto rounded-xl border-0 bg-white p-0 gap-0 shadow-xl dark:bg-slate-900 sm:rounded-xl">
          {viewJobOrder && (() => {
            const details = getJobOrderDetails(viewJobOrder);
            const booking = getBookingForJobOrder(viewJobOrder);
            const conflicts = getCrewConflicts(viewJobOrder);
            const money = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });
            return (
              <div className="bg-[#f1f4fa]">
                <ModalHeader
                  title="Job order details"
                  subtitle={details.jobOrder.jobOrderNo || 'Job order'}
                  aside={<StatusBadge status={details.status} variant="job-order-status" />}
                  closeLabel="Close job order details"
                />
                <div className="space-y-3 p-4">
                  {conflicts.length > 0 && <section role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 shadow-sm">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-red-800">
                      <TriangleAlert className="h-4 w-4" aria-hidden="true" />
                      Reassignment required
                    </h3>
                    <p className="mt-2 text-sm text-red-800">
                      This Job Order still lists crew with approved leave or emergency leave on the service date. Reassign them in Scheduling before downloading or distributing the Job Order.
                    </p>
                    <ul className="mt-2 space-y-1 text-sm text-red-800">
                      {conflicts.map((conflict) => (
                        <li key={`${conflict.requestId}-${conflict.crewId}`}>
                          {conflict.crewName} ({conflict.crewType === 'HELPER' ? 'Helper' : 'Driver'}) · {conflict.kind === 'EMERGENCY' ? 'Emergency leave' : 'Approved leave'} · {formatJobOrderDate(conflict.serviceDate)}
                        </li>
                      ))}
                    </ul>
                  </section>}
                  <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
                    <JobOrderSectionTitle>Client details</JobOrderSectionTitle>
                    <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <JobOrderDetail label="Booking no." value={details.jobOrder.bookingNo ?? '-'} />
                      <JobOrderDetail label="Client" value={details.client} />
                      <JobOrderDetail label="Contact number" value={formatPhoneLocal(details.contact)} />
                    </div>
                  </section>
                  <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
                    <JobOrderSectionTitle>Schedule</JobOrderSectionTitle>
                    <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <JobOrderDetail label="Date" value={formatJobOrderDate(details.date)} />
                      <JobOrderDetail label="Pickup time" value={formatJobOrderTime(details.pickupTime)} />
                      <JobOrderDetail label="Dispatch time" value={formatJobOrderTime(details.dispatchTime)} />
                    </div>
                  </section>
                  <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
                    <JobOrderSectionTitle>Vehicle and crew</JobOrderSectionTitle>
                    <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <JobOrderDetail label="Driver" value={details.driver} />
                      <JobOrderDetail label="Vehicle" value={`${details.vehiclePlate}${details.vehicleModel ? ` · ${details.vehicleModel}` : ''}`} />
                      <JobOrderDetail label="Helper/s" value={details.helpers.join(', ') || 'None'} />
                      {details.garage && <JobOrderDetail label="Garage" value={details.garage} />}
                    </div>
                  </section>
                  {(details.permitRequired || details.specialInstructions !== 'None') && <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-sm">
                    <h3 className="text-xs font-medium uppercase tracking-wider text-amber-800">Important notes</h3>
                    {details.permitRequired && <p className="mt-2 text-[15px] font-medium text-red-700">Barangay / subdivision permit required</p>}
                    {details.specialInstructions !== 'None' && <p className="mt-2 break-words text-[15px] text-amber-900">{details.specialInstructions}</p>}
                  </section>}
                  <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
                    <JobOrderSectionTitle>Route</JobOrderSectionTitle>
                    <div className="mt-3 flex gap-3">
                      <div className="flex w-3 shrink-0 flex-col items-center py-1"><span className="h-2.5 w-2.5 rounded-full bg-[#1a1f6e]" /><span className="my-1 min-h-8 flex-1 border-l-2 border-dashed border-slate-300" /><span className="h-2.5 w-2.5 rounded-full bg-[#e8b800]" /></div>
                      <div className="min-w-0 flex-1 space-y-4">
                        <JobOrderAddress label="Pickup address" value={deduplicateAddress(details.pickupAddress)} landmark={details.pickupLandmark} />
                        <JobOrderAddress label="Drop-off address" value={deduplicateAddress(details.dropOffAddress)} landmark={details.dropOffLandmark} />
                      </div>
                    </div>
                  </section>
                  <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
                    <JobOrderSectionTitle>Job details</JobOrderSectionTitle>
                    <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <JobOrderDetail label="Service" value={details.service} />
                      <JobOrderDetail label="Items" value={details.items} />
                      {!booking && details.protectiveMaterials.length > 0 && <JobOrderDetail label="Protective materials" value={details.protectiveMaterials.join(', ')} />}
                    </div>
                  </section>
                  <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
                    <JobOrderSectionTitle>Insurance &amp; payment</JobOrderSectionTitle>
                    <div className="mt-3 space-y-2.5">
                      <JobOrderPaymentRow divided label="Insurance" value={details.insurance} />
                      <JobOrderPaymentRow label="Payment Method" value={details.paymentMethod} />
                      {!booking && <TotalRow value={money.format(details.totalAmount)} />}
                    </div>
                  </section>
                  {booking && <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
                    <JobOrderSectionTitle>Payment details</JobOrderSectionTitle>
                    <div className="mt-3"><BookingCostSummary booking={booking} total={details.totalAmount} /></div>
                  </section>}
                  {booking?.id ? (
                    <PreTripInspectionReview
                      bookingUuid={booking.id}
                      vehicleLabel={details.vehiclePlate}
                      onReassign={() => {
                        setViewJobOrder(null);
                        navigate('/operations/scheduling', { state: { assignBookingId: booking.id } });
                      }}
                    />
                  ) : null}
                  {booking?.id ? <PostTripVehicleHold bookingUuid={booking.id} vehicleLabel={details.vehiclePlate} /> : null}
                </div>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function JobOrderDetail({ label, value }: { label: string; value?: string | number | null }) {
  const muted = !value || value === '-' || value === 'Not set' || value === 'None';
  return <div className="min-w-0"><p className="text-sm text-slate-600">{label}</p><p className={`mt-0.5 break-words text-[15px] font-medium ${muted ? 'font-normal text-slate-400' : 'text-slate-900'}`}>{value || 'Not set'}</p></div>;
}

function JobOrderSectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#1a1f6e]"><span aria-hidden="true" className="h-4 w-[3px] rounded-full bg-[#e8b800]" />{children}</h3>;
}

function JobOrderAddress({ label, value, landmark }: { label: string; value: string; landmark?: string }) {
  const muted = !value || value === '-';
  return <div className="min-w-0"><p className="text-sm text-slate-600">{label}</p><p className={`mt-0.5 break-words text-[14.5px] leading-relaxed ${muted ? 'font-normal text-slate-400' : 'font-medium text-slate-900'}`}>{value || 'Not set'}</p>{landmark && <p className="mt-0.5 break-words text-sm text-slate-600">Landmark / Map Pin: {landmark}</p>}</div>;
}

function JobOrderPaymentRow({ label, value, divided = false }: { label: string; value: string; divided?: boolean }) {
  const muted = value === 'Not set' || value === 'None';
  return <div className={`grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] items-start gap-3 ${divided ? 'border-b border-slate-100 pb-2.5' : ''}`}><span className="text-sm text-slate-600">{label}</span><span className={`break-words text-[15px] ${muted ? 'font-normal text-slate-400' : 'font-medium text-slate-900'}`}>{value}</span></div>;
}
