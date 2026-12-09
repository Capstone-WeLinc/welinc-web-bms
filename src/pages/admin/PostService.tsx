import { StatusFilter } from '../../components/ui/ListSearchFilters';
import DateRangeFilter from '../../components/ui/DateRangeFilter';
import ExportMenu from '../../components/ui/ExportMenu';
import ModalHeader from '../../components/ui/ModalHeader';
import TablePagination from '../../components/ui/TablePagination';
import PageHeader from '../../components/pageheader/Pageheader';
import { useState, useEffect } from 'react';
import { Search, Eye, MoreVertical, CheckCircle2, User as UserIcon, TriangleAlert, FileText, FileSpreadsheet, ClipboardList, Clock3 } from 'lucide-react';
import { toast } from '../../lib/toast';
import { api } from '../../lib/api';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { exportPostServiceExcel, toPostServiceExcelDate } from '../../lib/documents/postServiceExcel';
import StatusBadge from '../../components/shared/StatusBadge';
import KPICard from '../../components/shared/KpiCard';
import { Dialog, DialogContent } from '../../components/ui/Dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../components/ui/Dropdown';
import { usePostServicePage, type PostServiceTab } from '../../lib/post-service-page';
import { getCustomerServiceStatus, PostServiceDetails, type CustomerServiceBooking } from '../customerservice/CsPostService';

/**
 * Admin's Post-Service page. Spec bms/0039: Customer Service verifies and finalizes the records;
 * Admin monitors them here (view and export only). The server refuses edits from Admin as well.
 */
type BookingWithPostService = CustomerServiceBooking;

const FILTERS: PostServiceTab[] = ['All', 'Pending Review', 'Returned', 'Completed', 'Issue Reported'];

function formatDate(value?: string | null) {
  if (!value) return '-';
  return value;
}

function toNumber(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  const n = typeof value === 'number' ? value : Number(String(value).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

const completionCurrencyFormatter = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });

function formatCompletionAmount(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === '') return '-';
  return completionCurrencyFormatter.format(toNumber(value));
}

function formatPeso(n: number) {
  return `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function getApiErrorMessage(error: unknown, fallback: string): string {
  const err = error as { response?: { data?: { message?: string } }; message?: string };
  return err.response?.data?.message || err.message || fallback;
}

export default function PostService() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<PostServiceTab>('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);
  const [viewBooking, setViewBooking] = useState<BookingWithPostService | null>(null);
  const [retryingVmmsOdometer, setRetryingVmmsOdometer] = useState(false);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, filter, dateFrom, dateTo]);

  // Spec bms/0038: one page at a time from the server, with this page's filters and counts
  const list = usePostServicePage<BookingWithPostService>('admin', { search, tab: filter, dateFrom, dateTo }, currentPage, rowsPerPage, (error) => {
    toast.error('Failed to load Post-Service records', {
      description: getApiErrorMessage(error, 'Please try again.'),
    });
  });
  const { loading } = list;

  const totalPages = Math.max(1, Math.ceil(list.total / rowsPerPage));
  const safePage = list.page;
  const paginated = list.items;

  async function retryVmmsOdometer() {
    if (!viewBooking) return;
    setRetryingVmmsOdometer(true);
    try {
      const { data } = await api.post<NonNullable<CustomerServiceBooking['vmmsOdometerHandoff']>>(
        `/post-service/${encodeURIComponent(viewBooking.bookingId ?? viewBooking.id)}/vmms-odometer/retry`,
      );
      setViewBooking((current) => current ? {
        ...current,
        vmmsOdometerHandoff: { ...data, retryAvailable: data.status === 'FAILED' },
      } : current);
      await list.reload();
      toast.success('Flow D delivery retry started');
    } catch (error) {
      toast.error('Unable to retry VMMS odometer delivery', {
        description: getApiErrorMessage(error, 'Please try again.'),
      });
    } finally {
      setRetryingVmmsOdometer(false);
    }
  }

  const postServiceKpis = [
    { label: 'Total Records', value: list.counts.total, icon: ClipboardList, color: '#1a1f6e' },
    { label: 'Pending Review', value: list.counts.pendingReview, icon: Clock3, color: '#f59e0b' },
    { label: 'Completed', value: list.counts.completed, icon: CheckCircle2, color: '#10b981' },
    { label: 'Issues Reported', value: list.counts.issues, icon: TriangleAlert, color: '#ef4444' },
  ];

  async function exportPDF() {
    try {
      const filtered = await list.allFiltered();
      const doc = new jsPDF('l', 'mm', 'a4');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.setTextColor(7, 26, 82);
      doc.text('Post-Service Report', 14, 16);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(85, 112, 143);
      doc.text(`Exported ${new Date().toLocaleString('en-PH')}`, 14, 22);
      autoTable(doc, {
        startY: 28,
        head: [['Booking No.', 'Client', 'Service', 'Service Date', 'Payment', 'Amount Paid', 'Status']],
        body: filtered.map((booking) => [
          booking.bookingNo || '-', booking.client || '-', booking.service || '-', formatDate(booking.date),
          booking.paymentStatus || '-', formatCompletionAmount(booking.amountPaid), getCustomerServiceStatus(booking),
        ]),
        theme: 'grid',
        margin: { left: 14, right: 14, bottom: 16 },
        styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 2.5, textColor: [15, 23, 42], lineColor: [226, 232, 240] },
        headStyles: { fillColor: [11, 15, 74], textColor: [255, 255, 255], fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 250, 252] },
      });
      doc.save('post-service-report.pdf');
    } catch (error) {
      console.error('Failed to export post-service report', error);
      toast.error('Unable to export post-service report');
    }
  }

  async function exportExcel() {
    try {
      const filtered = await list.allFiltered();
      await exportPostServiceExcel(filtered.map((booking) => ({
        bookingNo: booking.bookingNo || '-',
        client: booking.client || '-',
        service: booking.service || '-',
        serviceDate: toPostServiceExcelDate(booking.date) || '-',
        payment: booking.paymentStatus || '-',
        amountPaid: booking.amountPaid == null ? null : toNumber(booking.amountPaid),
        status: getCustomerServiceStatus(booking),
      })));
    } catch (error) {
      console.error('Failed to export post-service report to Excel', error);
      toast.error('Unable to export post-service report');
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#1a1f6e]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={UserIcon}
        title="POST-SERVICE"
        subtitle={<>Monitor completed bookings, <span className="font-medium text-[#d4a72c]">payments, and service records</span></>}
        subtitleClassName="mt-1 text-sm text-slate-500"
        action={<div className="flex flex-wrap items-center justify-end gap-2">
          <DateRangeFilter from={dateFrom} to={dateTo} onFromChange={setDateFrom} onToChange={setDateTo} onClear={() => { setDateFrom(''); setDateTo(''); }} />
        </div>}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {postServiceKpis.map((kpi) => <KPICard key={kpi.label} label={kpi.label} value={kpi.value} icon={kpi.icon} iconColor={kpi.color} variant="dashboard-compact" />)}
      </div>

      {/* Search + Filters */}
      <div className="flex flex-col lg:flex-row items-start justify-between gap-4 lg:items-center border border-b-0 border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
          <div className="relative w-full lg:max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input
              type="text"
              placeholder="Search booking No. and client..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0a0f2e]/20"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusFilter options={FILTERS} value={filter} onChange={setFilter} />
            <ExportMenu options={[{ label: 'PDF', icon: FileText, onSelect: () => { void exportPDF(); } }, { label: 'Excel', icon: FileSpreadsheet, onSelect: () => { void exportExcel(); } }]} />
          </div>
      </div>

      {/* Table Card */}
      <div className="!mt-0 overflow-hidden rounded-none border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table key={filter} className="w-full text-sm">
            <thead className="bg-[#1a1f6e] text-white">
              <tr>
                <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide">Booking No.</th>
                <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide">Client</th>
                <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide">Service Date</th>
                <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide">Payment</th>
                <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide">Amount Paid</th>
                <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide">Status</th>
                <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginated.map((b) => (
                <tr key={`${filter}-${b.bookingId || b.id}`} className="hover:bg-slate-50">
                  <td className="px-3 py-2 font-mono font-medium text-slate-800">{b.bookingNo || '-'}</td>
                  <td className="px-3 py-2 text-slate-900">{b.client}</td>
                  <td className="px-3 py-2 text-slate-500">{formatDate(b.date)}</td>
                  <td className="px-3 py-2">
                    {b.paymentStatus ? <StatusBadge status={b.paymentStatus} size="xs" variant="outline" /> : '-'}
                  </td>
                  <td className="px-3 py-2 text-slate-900">
                    {b.amountPaid !== null && b.amountPaid !== undefined ? formatPeso(toNumber(b.amountPaid)) : '-'}
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge status={getCustomerServiceStatus(b)} size="xs" variant="outline" />
                  </td>
                  <td className="px-3 py-2">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600" aria-label="Booking actions">
                          <MoreVertical size={18} />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-fit min-w-0 whitespace-nowrap">
                        <DropdownMenuItem onClick={() => setViewBooking(b)} className="cursor-pointer">
                          <Eye size={16} className="mr-2" /> View
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              ))}
              {!paginated.length && (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-slate-500">
                    No post-service records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <TablePagination page={safePage} totalPages={totalPages} totalItems={list.total} pageSize={rowsPerPage} onPageChange={setCurrentPage} onPageSizeChange={size => { setRowsPerPage(size); setCurrentPage(1); }} />
      </div>

      {/* View Modal: the same record view Customer Service sees, including what the driver submitted */}
      <Dialog open={!!viewBooking} onOpenChange={() => setViewBooking(null)}>
        <DialogContent hideCloseButton aria-describedby={undefined} className="flex max-h-[90vh] w-[calc(100%-2rem)] max-w-[480px] flex-col gap-0 overflow-hidden rounded-2xl border-0 bg-white p-0 shadow-2xl sm:rounded-2xl">
          <ModalHeader title="Post-service record" closeLabel="Close post-service record" />
          {viewBooking && <PostServiceDetails
            booking={viewBooking}
            onRetryVmmsOdometer={retryVmmsOdometer}
            retryingVmmsOdometer={retryingVmmsOdometer}
            showVmmsOdometerHandoff
          />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
