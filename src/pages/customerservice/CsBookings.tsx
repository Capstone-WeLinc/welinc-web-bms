import { FilterChoice, FilterDateRange, FilterPanel, FilterSection } from '../../components/ui/FilterPanel';
import { useVmmsImpactMap } from '../../lib/vmms-impacts';
import { RepairFlag } from '../../components/shared/Repairs';
import { useAffectedRepairs } from '../../lib/repairs';
import DuplicateFlag from '../../components/shared/DuplicateFlag';
import { useDuplicates } from '../../lib/duplicates';
import BookingTabs, { type BookingTab } from '../../components/booking/BookingTabs';
import BookingArchive from '../shared/BookingArchive';
import ModalHeader from '../../components/ui/ModalHeader';
import { useState, useEffect, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { highlightClass, scrollToRow, useRecordTarget } from '../../lib/record-target';
import { Search, Eye, XCircle, AlertTriangle, CheckCircle, Plus, MoreVertical, CalendarDays, Printer, Pencil, Info, Clock3 } from 'lucide-react';
import { toast } from '../../lib/toast';
import type { Booking, BookingStatus } from '../../lib/types';
import StatusBadge from '../../components/shared/StatusBadge';
import TablePagination from '../../components/ui/TablePagination';
import NewBookingWizard from '../../components/booking/NewBookingWizard';
import BookingDetailsDialog from '../../components/booking/BookingDetailsDialog';
import EditBookingDialog from '../../components/booking/EditBookingDialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../../components/ui/Dialog';
import { Textarea } from '../../components/ui/Textarea';
import { DatePicker } from '../../components/ui/DatePicker';
import PageHeader from '../../components/pageheader/Pageheader';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../components/ui/Dropdown';
import { api } from '../../lib/api';
import { usePagedList } from '../../lib/paged-list';
import { normalizeBookingStatus, formatBookingAmount, downpaymentChanged, downpaymentError, downpaymentValue } from '../../lib/booking';

type BookingFilter = BookingStatus | 'All';

const MAINTENANCE_CLASH = 'Clashes with maintenance';

const TRUCK_PROBLEM_REASON = 'The assigned truck is under repair or maintenance and no replacement truck of the same type is available.';
const STATUS_FILTERS: BookingFilter[] = ['All', 'For Plotting', 'Assigned', 'Needs Reschedule', 'Rescheduled', 'Completed', 'Cancelled'];

function getApiErrorMessage(error: unknown, fallback: string): string {
  const err = error as { response?: { data?: { message?: string } }; message?: string };
  return err.response?.data?.message || err.message || fallback;
}

function toDateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function todayInputValue() {
  return toDateInputValue(new Date());
}

function maxAdvanceBookingDate() {
  const max = new Date();
  max.setFullYear(max.getFullYear() + 1);
  return toDateInputValue(max);
}

function toDateFilterValue(value?: string | null) {
  if (!value) return '';
  const isoDate = value.match(/^\d{4}-\d{2}-\d{2}/);
  if (isoDate) return isoDate[0];
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return toDateInputValue(date);
}

export default function Bookings() {
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab: BookingTab = searchParams.get('tab') === 'archived' ? 'archived' : 'bookings';
  const changeTab = (tab: BookingTab) => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'archived') next.set('tab', 'archived');
    else next.delete('tab');
    setSearchParams(next);
  };
  const [statusFilter, setStatusFilter] = useState<BookingFilter>('All');
  const [viewBooking, setViewBooking] = useState<Booking | null>(null);
  // A notification names its booking (spec bms/0021): list it and highlight its row, without opening it
  const [highlight, setHighlight] = useState('');
  useRecordTarget(({ record, recordNo }) => {
    if (!record || !recordNo) return;
    setViewBooking(null);
    setStatusFilter('All');
    setDateFrom('');
    setDateTo('');
    setSearch(recordNo);
    setCurrentPage(1);
    setHighlight(record);
  });
  const [editTouched, setEditTouched] = useState<Set<string>>(new Set());
  const touchEdit = (key: string) => setEditTouched(previous => new Set(previous).add(key));
  const [editBooking, setEditBooking] = useState<Booking | null>(null);
  const [editOriginal, setEditOriginal] = useState<Booking | null>(null);
  const [savingBooking, setSavingBooking] = useState(false);
  const [rescheduleBooking, setRescheduleBooking] = useState<Booking | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [discrepancyModal, setDiscrepancyModal] = useState<Booking | null>(null);
  const [discrepancyNote, setDiscrepancyNote] = useState('');
  const [generateJO, setGenerateJO] = useState<Booking | null>(null);
  const [showWizard, setShowWizard] = useState(false);
  const [cancelModal, setCancelModal] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [pendingChangeIds, setPendingChangeIds] = useState<Set<string>>(new Set());

  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);

  // Spec bms/0041: one page at a time from the server, with filters and status counts.
  const list = usePagedList<Booking, { forPlotting: number; assigned: number; forVerification: number; needsReschedule: number; rescheduled: number; completed: number; cancelled: number }>(
    '/booking/page', { status: statusFilter, search, dateFrom, dateTo }, currentPage, rowsPerPage, { forPlotting: 0, assigned: 0, forVerification: 0, needsReschedule: 0, rescheduled: 0, completed: 0, cancelled: 0 },
  );
  // Specs bms/0072 and 0074: why a booking has to move (VMMMS maintenance or the truck itself)
  const { impacts: maintenanceImpacts } = useVmmsImpactMap(list.items.map(item => item.id));
  const totalPages = Math.max(1, Math.ceil(list.total / rowsPerPage));
  const safePage = list.page;
  const { repairs } = useAffectedRepairs();
  const { duplicates, reload: reloadDuplicates } = useDuplicates();
  const paginated = list.items;

  const kpis = [
    { label: 'For Plotting', value: list.counts.forPlotting, color: '#f59e0b', icon: CalendarDays },
    { label: 'Assigned', value: list.counts.assigned, color: '#6366f1', icon: Clock3 },
    { label: 'Needs Reschedule', value: list.counts.needsReschedule, color: '#e11d48', icon: CalendarDays },
    { label: 'Rescheduled', value: list.counts.rescheduled, color: '#06b6d4', icon: CalendarDays },
    { label: 'Completed', value: list.counts.completed, color: '#10b981', icon: CheckCircle },
    { label: 'Cancelled', value: list.counts.cancelled, color: '#94a3b8', icon: XCircle },
  ];

  // Spec bms/0056 amendment: a new date for a booking flagged for a truck problem always goes to Admin.
  const truckProblem = !!rescheduleBooking
    && normalizeBookingStatus(rescheduleBooking.status) === 'Needs Reschedule'
    && !rescheduleBooking.rescheduleApprovalRequired;

  async function handleReschedule() {
    if (!rescheduleBooking || !rescheduleDate) return;
    const booking = rescheduleBooking;
    try {
      await api.post(`/booking/${booking.id}/change-requests`, { type: 'reschedule', date: rescheduleDate, ...(truckProblem && { reason: TRUCK_PROBLEM_REASON }) });
      setPendingChangeIds(previous => new Set(previous).add(booking.id));
      toast.success('Reschedule request submitted', { description: `${booking.bookingNo ?? '-'} is waiting for Admin approval.` });
      setRescheduleBooking(null);
      setRescheduleDate('');
    } catch (error: unknown) {
      const message = getApiErrorMessage(error, 'Unable to reschedule booking.');
      toast.error('Unable to request reschedule', { description: message });
    }
  }

  async function handleCancelBooking(booking: Booking) {
    if (!cancelReason.trim()) { toast.error('Enter a reason for the cancellation request.'); return; }
    try {
      await api.post(`/booking/${booking.id}/change-requests`, { type: 'cancel', reason: cancelReason.trim() });
      setPendingChangeIds(previous => new Set(previous).add(booking.id));
      setCancelModal(null); setCancelReason('');
      toast.success('Cancellation request submitted', { description: `${booking.bookingNo ?? '-'} is waiting for Admin approval.` });
    } catch (error: unknown) {
      const message = getApiErrorMessage(error, 'Unable to cancel booking.');
      toast.error('Unable to request cancellation', { description: message });
    }
  }

  const editError = (key: string) => {
    if (!editBooking) return '';
    const value = key === 'name' ? editBooking.fullName || editBooking.client : key === 'date' ? toDateFilterValue(editBooking.date) : key === 'service' ? editBooking.service : key === 'email' ? editBooking.email : key === 'contact' ? editBooking.contact : key === 'pickup' ? editBooking.pickupAddress : key === 'delivery' ? editBooking.deliveryAddress || editBooking.address : key === 'items' ? editBooking.itemDetails : key === 'status' ? editBooking.status : '';
    if (['name', 'service', 'date', 'email', 'contact', 'pickup', 'delivery', 'items'].includes(key) && !value?.trim()) return 'This field is required.';
    if (key === 'email' && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'The email address entered is invalid';
    if (key === 'contact' && value && !/^(?:\+63|0)9\d{9}$/.test(value)) return 'Enter a valid Philippine mobile number.';
    if (key === 'downpayment') return downpaymentError(editBooking);
    return '';
  };
  const hasEditBookingChanges = Boolean(editBooking && editOriginal && (
    editBooking.client !== editOriginal.client
    || (editBooking.fullName || editBooking.client) !== (editOriginal.fullName || editOriginal.client)
    || (editBooking.contact || undefined) !== (editOriginal.contact || undefined)
    || (editBooking.email || undefined) !== (editOriginal.email || undefined)
    || editBooking.service !== editOriginal.service
    || (editBooking.address || editBooking.deliveryAddress || undefined) !== (editOriginal.address || editOriginal.deliveryAddress || undefined)
    || (editBooking.pickupAddress || undefined) !== (editOriginal.pickupAddress || undefined)
    || (editBooking.deliveryAddress || undefined) !== (editOriginal.deliveryAddress || undefined)
    || (editBooking.itemDetails || undefined) !== (editOriginal.itemDetails || undefined)
    || (editBooking.specialInstructions || undefined) !== (editOriginal.specialInstructions || undefined)
    || Boolean(editBooking.permitRequired) !== Boolean(editOriginal.permitRequired)
    || downpaymentChanged(editBooking, editOriginal)
  ));

  async function handleUpdateBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editBooking || savingBooking) return;
    const requiredKeys = ['name', 'service', 'email', 'contact', 'pickup', 'delivery', 'items', 'downpayment'];
    setEditTouched(new Set(requiredKeys));
    if (requiredKeys.some(key => editError(key))) return;

    setSavingBooking(true);
    const id = editBooking.id;
    const allValues: Record<string, unknown> = {
      client: editBooking.client,
      fullName: editBooking.fullName || editBooking.client,
      contact: editBooking.contact || undefined,
      email: editBooking.email || undefined,
      service: editBooking.service,
      address: editBooking.address || editBooking.deliveryAddress || undefined,
      pickupAddress: editBooking.pickupAddress || undefined,
      deliveryAddress: editBooking.deliveryAddress || undefined,
      itemDetails: editBooking.itemDetails || undefined,
      specialInstructions: editBooking.specialInstructions || undefined,
      permitRequired: Boolean(editBooking.permitRequired),
    };
    const originalBooking = editOriginal ?? editBooking;
    const original: Record<string, unknown> = {
      client: originalBooking.client, fullName: originalBooking.fullName || originalBooking.client,
      contact: originalBooking.contact, email: originalBooking.email, service: originalBooking.service,
      address: originalBooking.address || originalBooking.deliveryAddress || undefined,
      pickupAddress: originalBooking.pickupAddress || undefined, deliveryAddress: originalBooking.deliveryAddress || undefined,
      itemDetails: originalBooking.itemDetails || undefined, specialInstructions: originalBooking.specialInstructions || undefined,
      permitRequired: Boolean(originalBooking.permitRequired),
    };
    const changes = Object.fromEntries(Object.entries(allValues).filter(([key, value]) => value !== original[key]));
    if (downpaymentChanged(editBooking, originalBooking)) changes.downpayment = downpaymentValue(editBooking);
    if (!Object.keys(changes).length) { setEditBooking(null); setSavingBooking(false); toast.info('No booking changes to submit.'); return; }
    try {
      await api.put(`/booking/${id}/details`, { changes });
      await list.refresh();
      setEditBooking(null);
      setEditOriginal(null);
      toast.success('Booking updated.');
    } catch (error: unknown) {
      toast.error('Unable to update booking', { description: getApiErrorMessage(error, 'Please try again.') });
    } finally {
      setSavingBooking(false);
    }
  }

  function handleFlagDiscrepancy() {
    if (!discrepancyModal || !discrepancyNote.trim()) return;
    api.put(`/booking/${discrepancyModal.id}/details`, { changes: { discrepancyNote: discrepancyNote.trim(), flagged: true } })
      .then(async () => {
        await list.refresh();
        toast.success('Booking discrepancy flagged.');
        setDiscrepancyModal(null); setDiscrepancyNote('');
      }).catch((error: unknown) => toast.error('Unable to submit discrepancy', { description: getApiErrorMessage(error, 'Please try again.') }));
  }

  async function handleNewBooking(booking: Booking) {
    try {
      const payload = {
        client: booking.client,
        service: booking.service,
        date: booking.date,
        pickupAddress: booking.pickupAddress,
        deliveryAddress: booking.deliveryAddress,
        pickupLandmark: booking.pickupLandmark,
        deliveryLandmark: booking.deliveryLandmark,
        address: booking.address,
        amount: booking.amount,
        totalAmount: booking.totalAmount,
        paymentStatus: booking.paymentStatus ?? 'Pending',
        paymentMethod: booking.paymentMethod,
        fullName: booking.fullName,
        contact: booking.contact,
        email: booking.email,
        serviceType: booking.serviceType,
        deliveryCategory: booking.deliveryCategory,
        selectedTruck: booking.selectedTruck,
        preferredTime: booking.preferredTime,
        deliveryLocation: booking.deliveryLocation,
        estimatedItems: booking.estimatedItems,
        itemDetails: booking.itemDetails,
        servicesAvailed: booking.servicesAvailed,
        protectiveMaterials: booking.protectiveMaterialLines ?? booking.protectiveMaterials,
        additionalServicesAvailed: booking.additionalServicesAvailed,
        hasInsurance: booking.hasInsurance,
        specialInstructions: booking.specialInstructions,
        notes: booking.notes,
        permitRequired: booking.permitRequired,
        status: booking.status ?? 'For Plotting',
      };
      await api.post('/booking', payload);
      await list.refresh();
      toast.success('Booking added successfully.');
    } catch (err) {
      console.error('Failed to create booking', err);
      toast.error('Unable to create booking', { description: getApiErrorMessage(err, 'Please check the booking details and try again.') });
      await list.refresh(); // Keeps the current page when this optional refresh fails
    }
  }

  useEffect(() => {
    const status = searchParams.get('status');
    const date = searchParams.get('date');
    const rescheduleBookingNo = searchParams.get('rescheduleBookingNo');
    if (status && STATUS_FILTERS.includes(status as BookingFilter)) {
      setStatusFilter(status as BookingFilter);
    } else {
      setStatusFilter('All');
    }
    const validDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '';
    // "to" alone opens everything up to that date, e.g. the dashboard's past-date bookings.
    const to = searchParams.get('to');
    const validTo = to && /^\d{4}-\d{2}-\d{2}$/.test(to) ? to : '';
    setDateFrom(validDate);
    setDateTo(validDate || validTo);
    if (rescheduleBookingNo) {
      setSearch(rescheduleBookingNo);
      setCurrentPage(1);
    }
  }, [searchParams]);

  useEffect(() => {
    const bookingNo = searchParams.get('rescheduleBookingNo');
    if (!bookingNo) return;
    const booking = list.items.find((item) => item.bookingNo === bookingNo);
    if (!booking || normalizeBookingStatus(booking.status) !== 'Needs Reschedule') return;

    setRescheduleBooking(booking);
    setRescheduleDate(toDateFilterValue(booking.date));
    setSearch('');
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('rescheduleBookingNo');
      return next;
    }, { replace: true });
  }, [list.items, searchParams, setSearchParams]);

  function handleStatusFilterClick(status: BookingFilter) {
    setStatusFilter(status);
    if (status === 'All') {
      setSearchParams({});
    } else {
      setSearchParams({ status });
    }
  }

  useEffect(() => {
    if (activeTab === 'archived') return;
    let mounted = true;
    const refreshPending = () => api.get<Array<{ type: string; bookingId?: string; status: string }>>('/approvals/mine')
      .then(({ data }) => { if (mounted) setPendingChangeIds(new Set(data.filter(item => item.type === 'booking' && item.status === 'Pending' && item.bookingId).map(item => item.bookingId!))); })
      .catch(() => undefined);
    refreshPending();
    const timer = window.setInterval(refreshPending, 60000);
    window.addEventListener('focus', refreshPending);
    return () => { mounted = false; window.clearInterval(timer); window.removeEventListener('focus', refreshPending); };
  }, [activeTab]);

  if (activeTab === 'archived') {
    return (
      <div className="space-y-6">
        <PageHeader
          icon={CalendarDays}
          title="BOOKING"
          subtitle="Search and view completed bookings archived by the end-of-day process."
          subtitleClassName="mt-1 text-sm text-slate-500"
        />
        <BookingTabs activeTab={activeTab} onChange={changeTab} />
        <BookingArchive />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={CalendarDays}
        title="BOOKING"
        subtitle={<>View and manage all customer <span className="font-medium text-[#d4a72c]">bookings</span></>}
        subtitleClassName="mt-1 text-sm text-slate-500"
        action={<div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            onClick={() => setShowWizard(true)}
            className="flex items-center gap-2 px-5 py-2.5 bg-[#1a1f6e] text-white rounded-lg font-semibold text-sm"
          >
            <Plus size={16} /> NEW BOOKING
          </button>
        </div>}
      />

      <BookingTabs activeTab={activeTab} onChange={changeTab} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
        {kpis.map(({ label, value, color, icon: Icon }) => (
          <div key={label} className="flex min-h-[96px] min-w-0 items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: `${color}18`, color }}>
              <Icon className="h-6 w-6" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium leading-5 text-slate-700">{label}</p>
              <p className="mt-1 text-[22px] font-bold leading-tight tabular-nums text-[#0b0f4a]">{value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Search + Filters */}
      <div className="flex flex-col lg:flex-row gap-4 items-start lg:items-center justify-between border border-b-0 border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
        <div className="relative w-full lg:max-w-md">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search booking no. or client..."
            className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0a0f2e]/20 placeholder:text-slate-400"
          />
        </div>
        <FilterPanel activeCount={[statusFilter !== 'All', Boolean(dateFrom || dateTo)].filter(Boolean).length} onClear={() => { handleStatusFilterClick('All'); setDateFrom(''); setDateTo(''); }}>
          <FilterSection title="Status"><FilterChoice options={STATUS_FILTERS} value={statusFilter} onChange={handleStatusFilterClick} ariaLabel="Filter by status" /></FilterSection>
          <FilterSection title="Date Range"><FilterDateRange from={dateFrom} to={dateTo} onFromChange={setDateFrom} onToChange={setDateTo} /></FilterSection>
        </FilterPanel>
      </div>

      {/* Table Card */}
      <div className="!mt-0 rounded-none border border-slate-200 bg-white overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="min-w-[900px] w-full table-auto font-sans text-sm">
            <thead>
              <tr className="bg-[#1a1f6e]">
                {['Booking No.', 'Client', 'Service', 'Date', 'Amount', 'Status', 'Actions'].map(h => (
                  <th key={h} className={`px-3 py-2 text-xs font-semibold text-white uppercase tracking-wide ${['Booking No.', 'Date', 'Amount', 'Actions'].includes(h) ? 'w-px whitespace-nowrap' : h === 'Service' ? 'whitespace-nowrap' : ''} ${h === 'Amount' ? 'text-right' : 'text-left'}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginated.map(b => (
                <tr key={b.id} ref={b.id === highlight ? scrollToRow : undefined} aria-current={b.id === highlight || undefined} className={`transition-colors ${b.id === highlight ? highlightClass : 'hover:bg-slate-50'}`}>
                  <td className="w-px whitespace-nowrap px-3 py-2 pr-6 align-middle">
                    <div className="flex flex-col items-start gap-1">
                      <span className="whitespace-nowrap font-mono text-sm font-medium text-slate-900">{b.bookingNo ?? '-'}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2 align-middle">
                    <p className="truncate text-sm font-medium leading-tight text-slate-900">{b.client}</p>
                    <p className="max-w-[360px] truncate text-sm leading-tight text-slate-500" title={b.address ?? b.deliveryAddress ?? b.pickupAddress ?? '?'}>{b.address ?? b.deliveryAddress ?? b.pickupAddress ?? '?'}</p>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 align-middle text-sm text-slate-900">{b.service}</td>
                  <td className="w-px whitespace-nowrap px-3 py-2 align-middle text-sm text-slate-900 tabular-nums">{b.date}</td>
                  <td className="w-px whitespace-nowrap px-3 py-2 align-middle text-right text-sm font-medium text-slate-900 tabular-nums">{formatBookingAmount(b.amount)}</td>
                  <td className="px-3 py-2 align-middle text-sm">
                    <StatusBadge status={normalizeBookingStatus(b.status)} size="xs" variant="outline" />
                    <RepairFlag trip={repairs[b.id]} />
                    {maintenanceImpacts[b.id] && (b.status === 'Needs Reschedule' || maintenanceImpacts[b.id].reason.startsWith(MAINTENANCE_CLASH)) && (
                      <span className="mt-1 block max-w-[220px] text-xs text-rose-700">{maintenanceImpacts[b.id].reason}</span>
                    )}
                    <DuplicateFlag bookingId={b.id} others={duplicates[b.id]} onDismissed={() => void reloadDuplicates()}
                      onRequestCancel={(other) => {
                        if (pendingChangeIds.has(other.id)) { toast.error(`${other.bookingNo} already has a request waiting for Admin.`); return; }
                        // The cancel dialog needs only the id and booking number
                        setCancelModal(other as unknown as Booking); setCancelReason('Duplicate booking');
                      }} />
                  </td>
                  <td className="w-px whitespace-nowrap px-3 py-2 align-middle text-sm">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button aria-label="Row actions" className="inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-slate-100 text-slate-900 transition-colors">
                          <MoreVertical size={16} />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        className="w-auto min-w-0 bg-white border border-slate-200 shadow-lg"
                      >
                        <DropdownMenuItem onClick={() => setViewBooking(b)} className="cursor-pointer flex items-center gap-2 text-slate-700 text-sm">
                          <Eye size={14} /> View
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={pendingChangeIds.has(b.id) || ['Completed', 'Cancelled'].includes(normalizeBookingStatus(b.status))} onClick={() => { setEditTouched(new Set()); setEditOriginal({ ...b }); setEditBooking({ ...b }); }} className="cursor-pointer flex items-center gap-2 text-slate-700 text-sm">
                          <Pencil size={14} /> Edit
                        </DropdownMenuItem>
                        {!['Cancelled', 'Completed'].includes(normalizeBookingStatus(b.status)) && (
                          <DropdownMenuItem disabled={pendingChangeIds.has(b.id)} onClick={() => { setRescheduleBooking(b); setRescheduleDate(b.date); }} className="cursor-pointer flex items-center gap-2 text-slate-700 text-sm">
                            <CalendarDays size={14} /> Reschedule
                          </DropdownMenuItem>
                        )}
                        {!['Cancelled', 'Completed'].includes(normalizeBookingStatus(b.status)) && (
                          <DropdownMenuItem disabled={pendingChangeIds.has(b.id)} onClick={() => { setCancelModal(b); setCancelReason(''); }} className="cursor-pointer flex items-center gap-2 text-red-600 text-sm focus:bg-[#fff1f1] focus:text-red-600">
                            <XCircle size={14} /> Cancel
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              ))}
              {paginated.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-12 text-center text-slate-400">No bookings found</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <TablePagination page={safePage} totalPages={totalPages} totalItems={list.total} pageSize={rowsPerPage} onPageChange={setCurrentPage} onPageSizeChange={size => { setRowsPerPage(size); setCurrentPage(1); }} />
      </div>

      <BookingDetailsDialog booking={viewBooking} onClose={() => setViewBooking(null)} />

      <EditBookingDialog
        booking={editBooking}
        onChange={update => setEditBooking(prev => prev ? update(prev) : prev)}
        touched={editTouched}
        onTouch={touchEdit}
        getError={editError}
        dateValue={editBooking ? toDateFilterValue(editBooking.date) : ''}
        canEditDate={false}
        saving={savingBooking}
        canSubmit={hasEditBookingChanges}
        onSubmit={handleUpdateBooking}
        onClose={() => { setEditBooking(null); setEditOriginal(null); }}
      />

      {/* ─── Reschedule Modal ─── */}
      <Dialog open={!!rescheduleBooking} onOpenChange={open => { if (!open) { setRescheduleBooking(null); setRescheduleDate(''); } }}>
        <DialogContent hideCloseButton className="gap-0 w-[calc(100%-2rem)] max-w-xl overflow-hidden rounded-2xl border-0 bg-transparent p-0 shadow-xl">
          <div className="flex max-h-[90vh] flex-col overflow-hidden rounded-2xl bg-white">
            <ModalHeader title="Reschedule booking" subtitle={rescheduleBooking?.bookingNo ?? '—'} closeLabel="Close reschedule booking" />

            <div className="space-y-3 overflow-y-auto bg-[#f1f4fa] p-4">
              <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">
                <Info size={16} className="shrink-0" aria-hidden="true" />
                <p>{rescheduleBooking?.rescheduleApprovalRequired
                  ? 'This booking was flagged after a failed pre-trip inspection. The date change must be approved by Admin before it takes effect.'
                  : truckProblem
                    ? 'The truck for this booking is under repair or maintenance and Operations has no replacement truck. Ask the customer for a new date, then send it for Admin approval. The date does not change until Admin approves.'
                    : 'Only the booking date can be changed.'}</p>
              </div>

              <section className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200/70 bg-white p-4">
                <div>
                  <p className="text-sm text-slate-600">Client</p>
                  <p className="mt-1 text-sm font-medium text-slate-900">{rescheduleBooking?.client ?? '—'}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-600">Current date</p>
                  <p className="mt-1 text-sm font-medium text-slate-900">{rescheduleBooking?.date ? new Date(`${toDateFilterValue(rescheduleBooking.date)}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}</p>
                </div>
              </section>

              <section className="rounded-xl border border-slate-200/70 bg-white p-4">
                <label id="reschedule-date-label" htmlFor="cs-reschedule-date" className="mb-2 block text-sm font-medium text-slate-700">New date</label>
                <DatePicker
                  id="cs-reschedule-date"
                  popover
                  required
                  ariaLabelledBy="reschedule-date-label"
                  className="[&>button]:!h-[42px] [&>button]:!rounded-lg [&>button]:!border-slate-300 [&>button]:!bg-white [&>button]:!px-3 [&>button]:!text-sm [&>button]:!text-slate-900 [&>button]:focus:!border-[#1a1f6e] [&>button]:focus:!ring-2 [&>button]:focus:!ring-[#1a1f6e]/20"
                  value={rescheduleDate}
                  onChange={setRescheduleDate}
                  min={todayInputValue()}
                  max={maxAdvanceBookingDate()}
                  placement="top"
                  placeholder="Select a new date"
                />
              </section>
            </div>

            <footer className="flex justify-end gap-2 border-t border-slate-200 bg-white px-4 py-3">
              <button type="button" onClick={() => { setRescheduleBooking(null); setRescheduleDate(''); }} className="inline-flex h-10 w-fit items-center whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReschedule}
                disabled={!rescheduleDate || rescheduleDate === toDateFilterValue(rescheduleBooking?.date)}
                className="inline-flex h-10 w-fit items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#030848] px-4 text-sm font-medium text-white hover:bg-[#141a6b] disabled:cursor-not-allowed disabled:border disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
              >
                <CalendarDays size={16} aria-hidden="true" /> {truckProblem ? 'Send for approval' : 'Save date'}
              </button>
            </footer>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── Cancel Confirmation Modal ─── */}
      <Dialog open={!!cancelModal} onOpenChange={open => { if (!open) { setCancelModal(null); setCancelReason(''); } }}>
        <DialogContent hideCloseButton className="max-w-sm bg-white text-slate-800 border border-slate-200 shadow-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <AlertTriangle size={18} /> Cancel Booking
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-slate-600">Request cancellation for booking <strong>{cancelModal?.bookingNo ?? '-'}</strong>. The booking stays active until Admin decides.</p>
            <label htmlFor="cancel-booking-reason" className="block text-sm font-medium text-slate-700">Reason for cancellation <span className="text-red-600">*</span></label>
            <Textarea id="cancel-booking-reason" value={cancelReason} onChange={event => setCancelReason(event.target.value)} maxLength={500} rows={3} placeholder="Enter the reason for this request" className="w-full rounded-lg border border-slate-300 text-sm focus-visible:ring-[#1a1f6e]/20" />
            <div className="flex justify-end gap-2">
              <button onClick={() => { setCancelModal(null); setCancelReason(''); }} className="px-4 py-2 text-sm bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 font-semibold">
                Cancel
              </button>
              <button disabled={!cancelReason.trim()} onClick={() => cancelModal && handleCancelBooking(cancelModal)} className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 font-semibold disabled:opacity-50">
                Request cancellation
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── Flag Discrepancy Modal ─── */}
      <Dialog open={!!discrepancyModal} onOpenChange={open => { if (!open) { setDiscrepancyModal(null); setDiscrepancyNote(''); } }}>
        <DialogContent className="max-w-md bg-white text-slate-800 border border-slate-200 shadow-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-600">
              <AlertTriangle size={18} /> Report Discrepancy
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="p-3 bg-rose-50 rounded-lg border border-rose-200 text-sm text-rose-700">
              This will flag booking <strong>{discrepancyModal?.bookingNo ?? '-'}</strong> as <strong>"For Plotting"</strong> and notify the client to correct or complete the missing details before the booking can proceed.
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700 block mb-1.5">Discrepancy Note <span className="text-red-500">*</span></label>
              <Textarea
                value={discrepancyNote}
                onChange={e => setDiscrepancyNote(e.target.value)}
                placeholder="Describe the specific discrepancy or missing information..."
                rows={4}
                className="resize-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => { setDiscrepancyModal(null); setDiscrepancyNote(''); }} className="px-4 py-2 text-sm bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 font-semibold">
                Cancel
              </button>
              <button onClick={handleFlagDiscrepancy} disabled={!discrepancyNote.trim()} className="px-4 py-2 text-sm bg-rose-600 text-white rounded-lg hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed font-semibold">
                Report & Return to Client
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── Generate JO Modal ─── */}
      <Dialog open={!!generateJO} onOpenChange={open => { if (!open) setGenerateJO(null); }}>
        <DialogContent className="max-w-sm bg-white text-slate-800 border border-slate-200 shadow-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Printer size={18} className="text-[#0a0f2e]" /> Generate Job Order
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              Generate a Job Order document for <strong>{generateJO?.client}</strong> ({generateJO?.bookingNo ?? '-'})?
            </p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setGenerateJO(null)} className="px-4 py-2 text-sm bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 font-semibold">
                Cancel
              </button>
              <button onClick={() => setGenerateJO(null)} className="px-4 py-2 text-sm bg-[#030848] text-white rounded-lg hover:bg-[#151b4f] font-semibold">
                Generate
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── New Booking Wizard ─── */}
      <NewBookingWizard
        open={showWizard}
        onClose={() => setShowWizard(false)}
        onConfirm={handleNewBooking}
      />
    </div>
  );
}
