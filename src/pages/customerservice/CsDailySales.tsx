import { apiProblem } from '../../lib/api-shapes';
import ModalHeader from '../../components/ui/ModalHeader';
import SalesReportDetailsDialog from '../../components/shared/SalesReportDetailsDialog';
import TablePagination from '../../components/ui/TablePagination';
import { useEffect, useMemo, useState } from 'react';
import {
  Truck,
  Banknote,
  Landmark,
  Wallet,
  Diamond,
  Calculator,
  MoreVertical,
  Eye,
  FileText,
  Download,
  RotateCcw,
  Send,
} from 'lucide-react';
import { exportReportPdf } from '../../lib/documents/reportExport';
import { useApp } from '../../contexts/AppContext';
import { toast } from '../../lib/toast';
import PageHeader from '../../components/pageheader/Pageheader';
import type { DailySalesEntry } from '../../lib/types';
import { api } from '../../lib/api';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../components/ui/Dropdown';

interface DailySalesSummary {
  date: string;
  totalInHouse: number;
  totalSubcontracted: number;
  totalCash: string;
  totalBdo: string;
  totalGcash: string;
  totalXendit: string;
  totalSales: string;
}

/** One table row: a draft to submit, a collection awaiting Admin approval, or a verified sale. */
type TableRow = { kind: 'verified'; key: string; entry: DailySalesEntry };

const peso = (value: number) => `₱${value.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function toNumber(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  const n = typeof value === 'number' ? value : Number(String(value).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}


function todayInManila(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

const SUMMARY_ITEMS = [
  { label: 'TOTAL IN-HOUSE', key: 'totalInHouse', icon: Truck, color: '#1a1f6e' },
  { label: 'TOTAL SUBCONTRACTED', key: 'totalSubcontracted', icon: Truck, color: '#6366f1' },
  { label: 'TOTAL CASH', key: 'totalCash', icon: Banknote, color: '#10b981' },
  { label: 'TOTAL BDO', key: 'totalBdo', icon: Landmark, color: '#0ea5e9' },
  { label: 'TOTAL GCASH', key: 'totalGcash', icon: Wallet, color: '#3b82f6' },
  { label: 'TOTAL XENDIT', key: 'totalXendit', icon: Diamond, color: '#8b5cf6' },
  { label: 'TOTAL SALES', key: 'totalSales', icon: Calculator, color: '#d4a72c' },
];

function SummaryCard({
  label,
  value,
  icon: Icon,
  color,
}: {
  label: string;
  value: string | number;
  icon: React.ElementType;
  color: string;
}) {
  return (
    <div className="min-w-0 h-full rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
      <div className="flex h-full min-w-0 items-start gap-3">
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
          style={{ backgroundColor: `${color}15` }}
        >
          <Icon className="h-5 w-5" style={{ color }} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold leading-4 text-slate-700 dark:text-slate-200">{label.toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())}</p>
          <p className="mt-1 break-words text-xl font-bold leading-tight tabular-nums text-[#0b0f4a] dark:text-white">{value}</p>
        </div>
      </div>
    </div>
  );
}

function ViewDialog({ entry, open, onClose }: { entry: DailySalesEntry | null; open: boolean; onClose: () => void }) {
  return <SalesReportDetailsDialog entry={open ? entry : null} onClose={onClose} />;
}

export default function CsDailySales() {
  const { user } = useApp();
  /** Spec bms/0043: the verified sales on this page, and how many there are in all. */
  const [entries, setEntries] = useState<DailySalesEntry[]>([]);
  const [salesTotal, setSalesTotal] = useState(0);
  const [salesToken, setSalesToken] = useState(0);
  const [summary, setSummary] = useState<DailySalesSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);
  const [viewEntry, setViewEntry] = useState<DailySalesEntry | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);
  const [refundEntry, setRefundEntry] = useState<DailySalesEntry | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refundSaving, setRefundSaving] = useState(false);

  const today = useMemo(todayInManila, []);

  async function requestRefund(event: React.FormEvent) {
    event.preventDefault();
    if (!refundEntry || !refundAmount || !refundReason.trim()) return;
    setRefundSaving(true);
    try {
      await api.post(`/collections/${encodeURIComponent(refundEntry.id)}/refund-requests`, { amount: refundAmount, reason: refundReason.trim() });
      toast.success('Refund request submitted for Admin approval.');
      setRefundEntry(null); setRefundAmount(''); setRefundReason('');
      setRefreshToken(value => value + 1);
    } catch (error: unknown) { toast.error(apiProblem(error).message || 'Unable to submit refund request.'); }
    finally { setRefundSaving(false); }
  }

  useEffect(() => {
    let mounted = true;
    setLoading(true);

    Promise.all([
      api.get<DailySalesSummary>(`/daily-sales/summary?date=${today}&completedOnly=true`),
    ])
      .then(([summaryRes]) => {
        if (mounted) {
          setSummary(summaryRes.data ?? null);
          setSalesToken((value) => value + 1);
        }
      })
      .catch(() => {
        if (mounted) {
          toast.error('Failed to load daily sales reports');
          setEntries([]);
          setSalesTotal(0);
          setSummary(null);
          setLoading(false);
        }
      });
    // On success the table stops loading once its first page of sales arrives

    return () => {
      mounted = false;
    };
  }, [today, refreshToken]);

  /** Submit an immutable snapshot of every sale for the reporting date. */
  async function submitDailyReport() {
    if (!salesTotal) {
      toast.error('There are no sales transactions to submit.');
      return;
    }
    setSubmitting(true);
    try {
      const { data } = await api.post<{ version: number; total: number }>(`/daily-sales/submit?date=${encodeURIComponent(today)}`);
      toast.success(`Daily Sales Report submitted (version ${data.version}).`, { description: `${data.total} transactions sent to Admin for review.` });
      setConfirmSubmit(false);
      setRefreshToken((value) => value + 1);
    } catch (error: unknown) {
      console.error('Failed to submit Daily Sales Report', error);
      toast.error(apiProblem(error).message || 'Failed to submit Daily Sales Report.');
    } finally {
      setSubmitting(false);
    }
  }

  const workRows = useMemo<TableRow[]>(() => [], []);

  const totalRows = workRows.length + salesTotal;
  const totalPages = Math.max(1, Math.ceil(totalRows / rowsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = (safePage - 1) * rowsPerPage;
  // Spec bms/0043: the server sends only the verified sales this page shows
  const salesOffset = Math.max(0, pageStart - workRows.length);
  const salesLimit = rowsPerPage - Math.min(rowsPerPage, Math.max(0, workRows.length - pageStart));
  useEffect(() => {
    if (!salesToken) return;
    let mounted = true;
    const limit = rowsPerPage >= Number.MAX_SAFE_INTEGER ? 'all' : String(Math.max(1, salesLimit));
    api.get<{ items: DailySalesEntry[]; total: number }>(`/daily-sales/page?date=${encodeURIComponent(today)}&completedOnly=true&offset=${salesOffset}&limit=${limit}`)
      .then(({ data }) => {
        if (!mounted) return;
        setEntries(salesLimit > 0 ? data.items ?? [] : []);
        setSalesTotal(data.total ?? 0);
      })
      .catch(() => { if (mounted) toast.error('Failed to load daily sales reports'); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [salesToken, salesOffset, salesLimit, rowsPerPage, today]);

  const paginatedRows = useMemo<TableRow[]>(() => [
    ...workRows.slice(pageStart, pageStart + rowsPerPage),
    ...entries.map((entry): TableRow => ({ kind: 'verified', key: `verified-${entry.id}`, entry })),
  ], [workRows, entries, pageStart, rowsPerPage]);

  /** Same report PDF as the Admin Reports tabs (Job Order style), in landscape for the sales columns. */
  async function downloadSalesReportPdf() {
    // Spec bms/0043: the report covers every recorded sale, so it loads them only when asked for
    let entries: DailySalesEntry[];
    try {
      entries = (await api.get<DailySalesEntry[]>(`/daily-sales/range?from=${today}&to=${today}&completedOnly=true`)).data ?? [];
    } catch {
      toast.error('Failed to load daily sales reports');
      return;
    }
    if (!entries.length) {
      toast.error('There are no sales records to export.');
      return;
    }
    const dateLabel = (value?: string | null) => {
      const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
      return match
        ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
        : value || '-';
    };
    const sum = (getValue: (entry: DailySalesEntry) => string | number | null | undefined) =>
      entries.reduce((total, entry) => total + Math.round(toNumber(getValue(entry)) * 100), 0) / 100;
    const dates = entries.map((entry) => entry.date).filter(Boolean).sort();
    const period = dates.length ? (dates[0] === dates[dates.length - 1] ? dateLabel(dates[0]) : `${dateLabel(dates[0])} to ${dateLabel(dates[dates.length - 1])}`) : 'All recorded sales';
    try {
      await exportReportPdf({
        reportName: 'Daily Sales Report',
        fileStem: 'daily-sales-report',
        period,
        filters: [],
        generatedBy: user?.fullName || 'Customer Service',
        generatedAt: new Date(),
        landscape: true,
        sections: [
          {
            kind: 'metrics', title: `Today's summary · ${dateLabel(today)}`, items: [
              { label: 'In-house trips', value: summary ? summary.totalInHouse : null, format: 'number' },
              { label: 'Subcontracted trips', value: summary ? summary.totalSubcontracted : null, format: 'number' },
              { label: 'Total sales', value: summary ? toNumber(summary.totalSales) : null, format: 'peso' },
              { label: 'Cash', value: summary ? toNumber(summary.totalCash) : null, format: 'peso' },
              { label: 'BDO', value: summary ? toNumber(summary.totalBdo) : null, format: 'peso' },
              { label: 'GCash', value: summary ? toNumber(summary.totalGcash) : null, format: 'peso' },
              { label: 'Xendit', value: summary ? toNumber(summary.totalXendit) : null, format: 'peso' },
            ],
          },
          {
            kind: 'table', title: 'Sales entries', note: `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}`,
            columns: [
              { header: 'Date', key: 'date' },
              { header: 'Client', key: 'client' },
              { header: 'Booking no.', key: 'bookingNo' },
              { header: 'Amount', key: 'amount', format: 'peso' },
              { header: 'Cash', key: 'cash', format: 'peso' },
              { header: 'BDO', key: 'bdo', format: 'peso' },
              { header: 'GCash', key: 'gcash', format: 'peso' },
              { header: 'Xendit', key: 'xendit', format: 'peso' },
              { header: 'Paid on', key: 'paidOn' },
              { header: 'Invoice', key: 'invoice' },
            ],
            rows: entries.map((entry) => ({
              date: dateLabel(entry.date),
              client: entry.clientName || '-',
              bookingNo: entry.bookingNo || '-',
              amount: toNumber(entry.amount),
              cash: toNumber(entry.cashPayment),
              bdo: toNumber(entry.bdoPayment),
              gcash: toNumber(entry.gcashPayment),
              xendit: toNumber(entry.xenditPayment),
              paidOn: entry.dateOfPayment ? dateLabel(entry.dateOfPayment) : '-',
              invoice: entry.traceNo || '-',
            })),
            totals: {
              amount: sum((entry) => entry.amount),
              cash: sum((entry) => entry.cashPayment),
              bdo: sum((entry) => entry.bdoPayment),
              gcash: sum((entry) => entry.gcashPayment),
              xendit: sum((entry) => entry.xenditPayment),
            },
          },
        ],
      });
      toast.success('Sales report downloaded.');
    } catch (error) {
      console.error('Failed to create the sales report PDF', error);
      toast.error('Unable to create the sales report PDF.');
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={FileText}
        title="DAILY SALES REPORT"
        subtitle={<>Review finalized sales and submit the complete daily report to Admin.</>}
        subtitleClassName="mt-1 text-sm text-slate-500"
        action={<div className="flex flex-row gap-2">
          <button
            type="button"
            onClick={() => setConfirmSubmit(true)}
            disabled={loading || submitting || salesTotal === 0}
            title={submitting ? 'Submitting report...' : salesTotal === 0 ? 'No sales transactions to submit' : 'Submit Daily Sales Report'}
            aria-label={submitting ? 'Submitting Daily Sales Report' : 'Submit Daily Sales Report'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#1a1f6e] text-white transition-colors hover:bg-[#151b4f] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Send className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={downloadSalesReportPdf}
            disabled={loading || salesTotal === 0}
            title="Download PDF"
            aria-label="Download PDF"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#d4a72c] text-white shadow-sm transition-colors hover:bg-[#bc9221] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>}
      />

      {/* Summary */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-5">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wide mb-4 flex items-center gap-2">
          <FileText className="w-4 h-4" />
          Daily Sales Summary - {summary?.date ? new Date(summary.date + 'T00:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : today}
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          {SUMMARY_ITEMS.map((item) => (
            <SummaryCard
              key={item.key}
              label={item.label}
              value={summary ? (summary[item.key as keyof DailySalesSummary] as string | number) : '-'}
              icon={item.icon}
              color={item.color}
            />
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-none border border-slate-200 bg-white shadow-sm overflow-hidden dark:border-slate-700 dark:bg-slate-800">
        <div className="overflow-x-auto">
          <table className="min-w-[1000px] w-full table-auto text-sm">
            <thead className="bg-[#1a1f6e]">
              <tr>
                {[
                  'DATE',
                  'CLIENT',
                  'AMOUNT',
                  'CASH',
                  'BDO',
                  'GCASH',
                  'XENDIT',
                  'DATE OF PAYMENT',
                  'INVOICE NO.',
                  'ACTION',
                ].map((col) => (
                  <th
                    key={col}
                    className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-white"
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-3 py-12 text-center text-slate-400">
                    Loading daily sales reports...
                  </td>
                </tr>
              ) : paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-3 py-12 text-center text-slate-400">
                    No sales transactions yet. Finalized Post-Service records will appear here.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row) => {
                  const entry = row.entry;
                  return (
                  <tr
                    key={row.key}
                    className="hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors"
                  >
                    <td className="px-3 py-2 text-slate-900 dark:text-slate-300 whitespace-nowrap">
                      {entry.date}
                    </td>
                    <td className="px-3 py-2">
                      <p className="font-semibold text-slate-900 dark:text-white">{entry.clientName}</p>
                      <p className="font-mono text-sm font-medium text-slate-500 dark:text-slate-400">{entry.bookingNo || '-'}</p>
                    </td>
                    <td className="px-3 py-2 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {entry.amount}
                    </td>
                    <td className="px-3 py-2 text-slate-900 dark:text-slate-300 whitespace-nowrap">
                      {toNumber(entry.cashPayment) !== 0 ? entry.cashPayment : '-'}
                    </td>
                    <td className="px-3 py-2 text-slate-900 dark:text-slate-300 whitespace-nowrap">
                      {toNumber(entry.bdoPayment) !== 0 ? entry.bdoPayment : '-'}
                    </td>
                    <td className="px-3 py-2 text-slate-900 dark:text-slate-300 whitespace-nowrap">
                      {toNumber(entry.gcashPayment) !== 0 ? entry.gcashPayment : '-'}
                    </td>
                    <td className="px-3 py-2 text-slate-900 dark:text-slate-300 whitespace-nowrap">
                      {toNumber(entry.xenditPayment) !== 0 ? entry.xenditPayment : '-'}
                    </td>
                    <td className="px-3 py-2 text-slate-900 dark:text-slate-300 whitespace-nowrap">
                      {entry.dateOfPayment}
                    </td>
                    <td className="px-3 py-2 text-slate-900 dark:text-slate-300 whitespace-nowrap">
                      {entry.traceNo}
                    </td>
                    <td className="px-3 py-2">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <MoreVertical className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => setViewEntry(entry)}>
                            <Eye className="w-4 h-4 mr-2" />
                            View
                          </DropdownMenuItem>
                          {entry.sourceType !== 'post-service' && toNumber(entry.amount) > 0 && <DropdownMenuItem onClick={() => { setRefundEntry(entry); setRefundAmount(String(toNumber(entry.amount))); setRefundReason(''); }}>
                            <RotateCcw className="mr-2 h-4 w-4" />Request refund
                          </DropdownMenuItem>}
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
        <TablePagination page={safePage} totalPages={totalPages} totalItems={totalRows} pageSize={rowsPerPage} onPageChange={setCurrentPage} onPageSizeChange={size => { setRowsPerPage(size); setCurrentPage(1); }} />
      </div>

      {confirmSubmit && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4" onMouseDown={event => { if (event.target === event.currentTarget && !submitting) setConfirmSubmit(false); }}>
        <div role="dialog" aria-modal="true" aria-labelledby="submit-daily-report-title" className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <ModalHeader plain titleId="submit-daily-report-title" title="Submit Daily Sales Report?" subtitle={today} onClose={() => setConfirmSubmit(false)} closeDisabled={submitting} closeLabel="Close report confirmation" />
          <div className="space-y-3 p-4">
            <p className="text-sm text-slate-600">This submits the complete report for the date, including every finalized sale and all transaction rows, not only the rows visible on this page.</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {[
                ['Transactions', salesTotal], ['Total In-House', summary?.totalInHouse ?? 0], ['Total Subcontracted', summary?.totalSubcontracted ?? 0],
                ['Total Cash', summary?.totalCash ?? peso(0)], ['Total BDO', summary?.totalBdo ?? peso(0)], ['Total GCash', summary?.totalGcash ?? peso(0)],
                ['Total Xendit', summary?.totalXendit ?? peso(0)], ['Total Sales', summary?.totalSales ?? peso(0)],
              ].map(([label, value]) => <div key={String(label)} className="rounded-lg bg-slate-50 px-3 py-2"><p className="text-xs text-slate-500">{label}</p><p className="mt-0.5 font-semibold text-slate-900">{value}</p></div>)}
            </div>
          </div>
          <footer className="flex justify-end gap-2 border-t border-slate-200 px-4 py-3">
            <button type="button" disabled={submitting} onClick={() => setConfirmSubmit(false)} className="h-10 rounded-lg border border-slate-300 px-4 text-sm text-slate-700">Cancel</button>
            <button type="button" disabled={submitting} onClick={() => void submitDailyReport()} className="h-10 rounded-lg bg-[#030848] px-4 text-sm font-medium text-white disabled:opacity-50">{submitting ? 'Submitting...' : 'Submit Report'}</button>
          </footer>
        </div>
      </div>}
      <ViewDialog entry={viewEntry} open={!!viewEntry} onClose={() => setViewEntry(null)} />
      {refundEntry && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4" onMouseDown={event => { if (event.target === event.currentTarget && !refundSaving) setRefundEntry(null); }}>
        <form onSubmit={requestRefund} role="dialog" aria-modal="true" aria-labelledby="refund-request-title" className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-[#f1f4fa] shadow-2xl">
          <ModalHeader plain titleId="refund-request-title" title="Request refund" subtitle={`${refundEntry.bookingNo} · ${refundEntry.clientName}`} onClose={() => setRefundEntry(null)} closeDisabled={refundSaving} closeLabel="Close request refund" />
          <div className="space-y-4 p-4"><p className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">This submits a request for Admin approval. It does not issue the refund now.</p><label className="block text-sm font-medium text-slate-700">Refund amount (PHP)<input required type="number" min="0.01" max={toNumber(refundEntry.amount)} step="0.01" value={refundAmount} onChange={event => setRefundAmount(event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#1a1f6e] focus:outline-none focus:ring-2 focus:ring-[#1a1f6e]/20" /></label><label className="block text-sm font-medium text-slate-700">Reason<input required maxLength={500} value={refundReason} onChange={event => setRefundReason(event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#1a1f6e] focus:outline-none focus:ring-2 focus:ring-[#1a1f6e]/20" placeholder="Reason for the refund" /></label></div>
          <footer className="flex justify-end gap-2 border-t border-slate-200 bg-white px-4 py-3"><button type="button" disabled={refundSaving} onClick={() => setRefundEntry(null)} className="inline-flex h-10 w-fit items-center whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 text-sm text-slate-700">Cancel</button><button type="submit" disabled={refundSaving || !refundAmount || !refundReason.trim()} className="inline-flex h-10 w-fit items-center whitespace-nowrap rounded-lg bg-[#030848] px-4 text-sm font-medium text-white disabled:bg-slate-100 disabled:text-slate-400">{refundSaving ? 'Submitting...' : 'Submit request'}</button></footer>
        </form>
      </div>}
    </div>
  );
}
