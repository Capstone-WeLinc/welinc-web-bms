import { RepairFlag } from '../../components/shared/Repairs';
import { useAffectedRepairs } from '../../lib/repairs';
import { useVmmsImpactMap } from '../../lib/vmms-impacts';
import DuplicateFlag from '../../components/shared/DuplicateFlag';
import { useDuplicates } from '../../lib/duplicates';
import BookingTabs, { type BookingTab } from '../../components/booking/BookingTabs';
import BookingArchive from '../shared/BookingArchive';
import PageHeader from '../../components/pageheader/Pageheader';
import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { highlightClass, scrollToRow, useRecordTarget } from '../../lib/record-target';
import { Eye, XCircle, AlertTriangle, CheckCircle, CalendarDays, Printer, Truck, Clock3 } from 'lucide-react';
import { toast } from '../../lib/toast';
import type { Booking, BookingStatus } from '../../lib/types';
import StatusBadge from '../../components/shared/StatusBadge';
import TablePagination from '../../components/ui/TablePagination';
import BookingDetailsDialog from '../../components/booking/BookingDetailsDialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../../components/ui/Dialog';
import { Textarea } from '../../components/ui/Textarea';
import { api } from '../../lib/api';
import { usePagedList } from '../../lib/paged-list';
import { normalizeBookingStatus, formatBookingAmount } from '../../lib/booking';
import { subscribeToBookingStatusUpdates } from '../../lib/booking-sync';
import WelincReviewPanel from '../../components/booking/WelincReviewPanel';
import { FilterChoice, FilterDateRange, FilterPanel, FilterSection } from '../../components/ui/FilterPanel';
import { SearchInput } from '../../components/ui/ListSearchFilters';

type BookingFilter = BookingStatus | 'All';

const STATUS_FILTERS: BookingFilter[] = ['All', 'For Plotting', 'Assigned', 'Needs Reschedule', 'Rescheduled', 'Completed', 'Cancelled'];
const STATUS_FILTER_OPTIONS = STATUS_FILTERS.map(status => ({ value: status, label: status }));

/** The one-action button style used in table rows (same as Scheduling, spec bms/0016). */
const SINGLE_ACTION_CLASS = 'inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/30';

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
  const [discrepancyModal, setDiscrepancyModal] = useState<Booking | null>(null);
  const [discrepancyNote, setDiscrepancyNote] = useState('');
  const [generateJO, setGenerateJO] = useState<Booking | null>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);

  // Spec bms/0041: one page at a time from the server, with the filters and status counts.
  const list = usePagedList<Booking, { forPlotting: number; assigned: number; forVerification: number; needsReschedule: number; rescheduled: number; completed: number; cancelled: number }>(
    '/booking/page', { status: statusFilter, search, dateFrom, dateTo }, currentPage, rowsPerPage, { forPlotting: 0, assigned: 0, forVerification: 0, needsReschedule: 0, rescheduled: 0, completed: 0, cancelled: 0 },
  );
  // Spec bms/0074: why a booking has to move
  const { impacts: truckNotes } = useVmmsImpactMap(list.items.map(item => item.id));
  const totalPages = Math.max(1, Math.ceil(list.total / rowsPerPage));
  const safePage = list.page;
  const { repairs } = useAffectedRepairs();
  const { duplicates } = useDuplicates();
  const paginated = list.items;

  const kpis = [
    { label: 'For Plotting', value: list.counts.forPlotting, color: '#f59e0b', icon: CalendarDays },
    { label: 'Assigned', value: list.counts.assigned, color: '#6366f1', icon: Clock3 },
    { label: 'Needs Reschedule', value: list.counts.needsReschedule, color: '#e11d48', icon: CalendarDays },
    { label: 'Rescheduled', value: list.counts.rescheduled, color: '#06b6d4', icon: CalendarDays },
    { label: 'Completed', value: list.counts.completed, color: '#10b981', icon: CheckCircle },
    { label: 'Cancelled', value: list.counts.cancelled, color: '#94a3b8', icon: XCircle },
  ];

  function handleFlagDiscrepancy() {
    if (!discrepancyModal || !discrepancyNote.trim()) return;
    list.setItems(prev => prev.map(b =>
      b.id === discrepancyModal.id
        ? { ...b, status: 'For Plotting' as BookingStatus, discrepancyNote: discrepancyNote.trim(), flagged: true }
        : b
    ));
    api.put(`/booking/${discrepancyModal.id}`, { status: 'For Plotting', discrepancyNote: discrepancyNote.trim(), flagged: true, ...(discrepancyModal.version && { expectedVersion: discrepancyModal.version }) })
      .catch(() => { void list.refresh(); });
    setDiscrepancyModal(null);
    setDiscrepancyNote('');
    toast.success('Booking flagged', { description: `${discrepancyModal.bookingNo ?? '-'} was returned to client for correction.` });
  }

  useEffect(() => {
    const status = searchParams.get('status');
    if (status && STATUS_FILTERS.includes(status as BookingFilter)) {
      setStatusFilter(status as BookingFilter);
    } else {
      setStatusFilter('All');
    }
  }, [searchParams]);

  function handleStatusFilterClick(status: BookingFilter) {
    setStatusFilter(status);
    if (status === 'All') {
      setSearchParams({});
    } else {
      setSearchParams({ status });
    }
  }

  // The page shown refreshes every 5 seconds, on focus and when a booking's status changes, as before
  const refreshList = list.refresh;
  useEffect(() => {
    if (activeTab === 'archived') return;
    const refreshBookings = () => { void refreshList(); };
    const unsubscribe = subscribeToBookingStatusUpdates(refreshBookings);
    window.addEventListener('focus', refreshBookings);
    const refreshId = window.setInterval(refreshBookings, 5000);
    return () => {
      unsubscribe();
      window.removeEventListener('focus', refreshBookings);
      window.clearInterval(refreshId);
    };
  }, [refreshList, activeTab]);

  if (activeTab === 'archived') {
    return (
      <div className="space-y-6">
        <PageHeader
          icon={Truck}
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
      {/* Header Card */}
      <PageHeader
        icon={Truck}
        title="BOOKING"
        subtitle={<>View and manage all customer <span className="font-medium text-[#d4a72c]">bookings</span></>}
        subtitleClassName="mt-1 text-sm text-slate-500"
      />

      <BookingTabs activeTab={activeTab} onChange={changeTab} />

      <WelincReviewPanel />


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
      <div className="flex flex-wrap items-center justify-between gap-3 border border-b-0 border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
        <SearchInput value={search} onChange={setSearch} placeholder="Search booking no. or client..." />
        <FilterPanel activeCount={[statusFilter !== 'All', Boolean(dateFrom || dateTo)].filter(Boolean).length} onClear={() => { handleStatusFilterClick('All'); setDateFrom(''); setDateTo(''); }}>
          <FilterSection title="Status"><FilterChoice options={STATUS_FILTER_OPTIONS} value={statusFilter} onChange={handleStatusFilterClick} ariaLabel="Filter by status" /></FilterSection>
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
                    {b.status === 'Needs Reschedule' && truckNotes[b.id] && (
                      <span className="mt-1 block max-w-[220px] text-xs text-rose-700">{truckNotes[b.id].reason}</span>
                    )}
                    <DuplicateFlag bookingId={b.id} others={duplicates[b.id]} />
                  </td>
                  <td className="w-px whitespace-nowrap px-3 py-2 align-middle text-sm">
                    {/* Admin only views bookings here (spec bms/0021); one action, so no ⋮ menu (spec bms/0016) */}
                    <button type="button" onClick={() => setViewBooking(b)} aria-label={`View ${b.bookingNo ?? 'booking'}`} title="View" className={SINGLE_ACTION_CLASS}>
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    </button>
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

    </div>
  );
}
