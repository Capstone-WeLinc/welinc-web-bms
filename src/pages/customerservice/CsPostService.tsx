import { FilterChoice, FilterDateRange, FilterPanel, FilterSection } from '../../components/ui/FilterPanel';
import ExportMenu from '../../components/ui/ExportMenu';
import ModalHeader from '../../components/ui/ModalHeader';
import TablePagination from '../../components/ui/TablePagination';
import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock3,
  ClipboardList,
  Edit3,
  Eye,
  MoreVertical,
  Search,
  TriangleAlert,
  WalletCards,
  FileText,
  FileSpreadsheet,
} from 'lucide-react';
import { toast } from '../../lib/toast';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { exportPostServiceExcel, toPostServiceExcelDate } from '../../lib/documents/postServiceExcel';
import type { Booking } from '../../lib/types';
import StatusBadge from '../../components/shared/StatusBadge';
import { highlightClass, scrollToRow, useRecordTarget } from '../../lib/record-target';
import KPICard from '../../components/shared/KpiCard';
import { Textarea } from '../../components/ui/Textarea';
import { Dialog, DialogContent, DialogClose } from '../../components/ui/Dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../components/ui/Dropdown';
import { api } from '../../lib/api';
import { usePostServicePage } from '../../lib/post-service-page';
import { PROTECTIVE_MATERIALS } from '../../components/booking/CostSummary';
import PageHeader from '../../components/pageheader/Pageheader';
import { notifyBookingStatusUpdated } from '../../lib/booking-sync';
import { COMPLETION_TEXT_MAX_WORDS, validateCompletionText } from '../../lib/completion-text-validation';
import { remainingBalance } from '../../lib/booking';

/** A post-service row as completion sends it (spec bms/0039 adds the finalized state and the driver's report). */
export interface VmmsOdometerHandoff {
  status: string;
  blockReason: string | null;
  attempts: number;
  lastStatusCode: number | null;
  lastError: string | null;
  createdAt: string;
  deliveredAt: string | null;
  retryAvailable?: boolean;
}

export interface CustomerServiceBooking extends Omit<Booking, 'version'> {
  postServiceStatus?: string | null;
  finalized?: boolean;
  finalizedAt?: string | null;
  submittedAt?: string | null;
  reportedPaymentMethod?: string | null;
  reportedAddOnPayment?: string | null;
  reportedOdometerKm?: number | null;
  reportedOdometerReceivedAt?: string | null;
  vmmsOdometerHandoff?: VmmsOdometerHandoff | null;
  returnedAt?: string | null;
  returnedBy?: string | null;
  returnReason?: string | null;
  addOnItems?: { name: string; price: number; quantity?: number }[];
  addOnTotal?: number;
  /** Booking amount plus the record's add-ons */
  amountDue?: number | null;
  /** The record as read; sent back on finalize */
  version?: string | null;
}

type FilterTab = 'All' | 'Pending Review' | 'Returned' | 'Completed' | 'Issue Reported';
const MAX_POST_SERVICE_ADD_ON_UNITS = 50;

type AddOnDisplayItem = { name: string; price: number | null; quantity: number };

function addOnNameKey(name: string) {
  return name.normalize('NFKC').toLowerCase().replace(/×/g, 'x').replace(/\s+/g, '');
}

function canonicalAddOnName(name: string) {
  return PROTECTIVE_MATERIALS.find((material) => addOnNameKey(material.name) === addOnNameKey(name))?.name ?? name;
}

function addOnDisplayItems(booking: CustomerServiceBooking): AddOnDisplayItem[] {
  const items = new Map<string, AddOnDisplayItem>();
  for (const item of booking.addOnItems ?? []) {
    const name = canonicalAddOnName(item.name);
    const key = addOnNameKey(name);
    const quantity = typeof item.quantity === 'number' && Number.isSafeInteger(item.quantity) && item.quantity > 0
      ? item.quantity
      : 1;
    const existing = items.get(key);
    items.set(key, {
      name,
      price: item.price,
      quantity: (existing?.quantity ?? 0) + quantity,
    });
  }
  for (const rawName of Array.isArray(booking.additionalMaterials) ? booking.additionalMaterials : []) {
    const name = canonicalAddOnName(rawName);
    const key = addOnNameKey(name);
    if (!items.has(key)) items.set(key, { name, price: null, quantity: 1 });
  }
  return [...items.values()];
}

function formatPostServiceDate(value?: string | null) {
  if (!value) return 'Not recorded';
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  return <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1a1f6e]"><span className="h-4 w-[3px] rounded-full bg-[#e8b800]" aria-hidden="true" />{children}</h3>;
}

function Detail({ label, value, muted = false }: { label: string; value: string; muted?: boolean }) {
  return <div className="min-w-0"><p className="text-sm text-slate-600">{label}</p><p className={`mt-1 break-words text-[15px] font-medium ${muted ? 'text-slate-400' : 'text-slate-900'}`}>{value}</p></div>;
}
const FILTERS: FilterTab[] = ['All', 'Pending Review', 'Returned', 'Completed', 'Issue Reported'];

function getApiErrorMessage(error: unknown, fallback: string): string {
  const err = error as { response?: { data?: { message?: string } }; message?: string };
  return err.response?.data?.message || err.message || fallback;
}

/** The completion service's conflict code, when there is one (POST_SERVICE_FINALIZED, POST_SERVICE_CHANGED). */
function getApiErrorCode(error: unknown): string | undefined {
  return (error as { response?: { data?: { code?: string } } }).response?.data?.code;
}

function formatDateTime(value?: string | null) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * What the driver sent from the mobile app, shown to Customer Service as reference while verifying
 * (spec bms/0039). Shown only for records a driver submitted.
 */
function DriverReport({ booking }: { booking: CustomerServiceBooking }) {
  if (!booking.submittedAt && !booking.reportedPaymentMethod && booking.reportedOdometerKm == null) return null;
  const priced = booking.addOnItems ?? [];
  const items = addOnDisplayItems(booking);
  return (
    <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
      <SectionHeading>Submitted from the mobile app</SectionHeading>
      <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-4">
        <Detail label="Submitted" value={formatDateTime(booking.submittedAt)} muted={!booking.submittedAt} />
        <Detail label="Received by BMS" value={formatDateTime(booking.reportedOdometerReceivedAt)} muted={!booking.reportedOdometerReceivedAt} />
        <Detail
          label="Closing odometer"
          value={booking.reportedOdometerKm == null ? 'Not reported' : `${booking.reportedOdometerKm.toLocaleString('en-PH', { maximumFractionDigits: 2 })} km`}
          muted={booking.reportedOdometerKm == null}
        />
        {booking.returnReason ? <Detail label="Returned for correction" value={booking.returnReason} /> : null}
        <Detail label="Booked payment method" value={booking.requestedPaymentMethod || 'Not recorded'} muted={!booking.requestedPaymentMethod} />
        <Detail label="Payment method reported" value={booking.reportedPaymentMethod || 'Not reported'} muted={!booking.reportedPaymentMethod} />
        <Detail label="Add-ons payment reported" value={items.length ? booking.reportedAddOnPayment || 'Not reported' : 'No add-ons'} muted={!items.length || !booking.reportedAddOnPayment} />
      </div>
      {items.length > 0 && (
        <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
          {items.map((item) => (
            <li key={item.name} className="flex items-center justify-between px-3 py-2 text-sm">
              <span className="text-slate-800">{item.name}{item.quantity > 1 ? ` × ${item.quantity}` : ''}</span><span className="font-medium text-slate-900">{item.price === null ? 'Not priced' : formatAmount(item.price * item.quantity)}</span>
            </li>
          ))}
          {priced.length > 0 && (
            <li className="flex items-center justify-between bg-slate-50 px-3 py-2 text-sm font-semibold text-[#1a1f6e]">
              <span>Add-ons total</span><span>{formatAmount(booking.addOnTotal ?? 0)}</span>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}

function formatAmount(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === '') return '-';
  const amount = typeof value === 'number' ? value : Number(String(value).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(amount)
    ? `₱${amount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : String(value);
}

const completionCurrencyFormatter = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });

function formatCompletionAmount(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === '') return '-';
  const amount = numericAmount(value);
  return Number.isFinite(amount) ? completionCurrencyFormatter.format(amount) : String(value);
}

function numericAmount(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === '') return 0;
  const amount = typeof value === 'number' ? value : Number(String(value).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(amount) ? amount : 0;
}

export function uniqueBookings(rows: CustomerServiceBooking[]) {
  const seen = new Set<string>();
  return rows.filter((booking) => {
    if (/^cancelled?$/i.test(String(booking.status).trim())) return false;
    const key = String(booking.bookingId ?? booking.id);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function formatArrivalTime(value?: string | null) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  if (/^1970-01-01T/.test(value)) {
    const hour = date.getUTCHours() % 12 || 12;
    const period = date.getUTCHours() >= 12 ? 'PM' : 'AM';
    return `${hour}:${String(date.getUTCMinutes()).padStart(2, '0')} ${period}`;
  }
  return date.toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' });
}

function formatTimeOnly(value: string) {
  const timeMatch = value.match(/(?:T|\s)(\d{2}:\d{2})/);
  const time = timeMatch?.[1] ?? value.match(/^(\d{1,2}:\d{2})/)?.[1];
  if (!time) return value;
  const date = new Date(value);
  const isStoredTimeOnly = /^1970-01-01T/.test(value) && !Number.isNaN(date.getTime());
  const [rawHour, minute] = isStoredTimeOnly
    ? [date.getUTCHours(), date.getUTCMinutes()]
    : time.split(':').map(Number);
  const period = rawHour >= 12 ? 'PM' : 'AM';
  const hour = rawHour % 12 || 12;
  return `${hour}:${String(minute).padStart(2, '0')} ${period}`;
}

/**
 * The server sends the status. A returned submission waits on the Driver; issues remain visible,
 * finalized work is Completed, and other open work is Pending Review.
 */
export function getCustomerServiceStatus(booking: CustomerServiceBooking) {
  if (booking.postServiceStatus === 'Returned') return 'Returned';
  if (booking.issueReported) return 'Issue Reported';
  return booking.postServiceStatus || 'Pending Review';
}

function handoffReason(reason: string | null) {
  if (!reason) return 'No block reason';
  const explanations: Record<string, string> = {
    FLOW_D_DELIVERY_DISABLED: 'Flow D delivery is disabled; BMS has not sent this reading to VMMMS.',
    INVALID_ODOMETER_READING: 'Flow D requires a positive whole-kilometre reading. The original BMS reading is unchanged.',
    MISSING_DRIVER_SUBMIT_TIME: 'The driver submission time is missing, so BMS cannot build the Flow D event.',
    TRIP_CONTEXT_MISSING: 'No linked pre-trip start and inspection were found.',
    DISPATCH_CONTEXT_UNAVAILABLE: 'BMS could not read the linked pre-trip context from Dispatch.',
    SUBMISSION_VEHICLE_MISSING: 'The Driver submission did not include the assigned VMMMS vehicle.',
    TRIP_VEHICLE_MISMATCH: 'The vehicle recorded at trip start differs from the vehicle in the Driver submission.',
    INVALID_OR_INCOMPLETE_PAYLOAD: 'The saved Flow D event did not pass payload validation.',
  };
  return explanations[reason] ?? reason;
}

export function PostServiceDetails({
  booking,
  onRetryVmmsOdometer,
  retryingVmmsOdometer = false,
  showVmmsOdometerHandoff = false,
}: {
  booking: CustomerServiceBooking;
  onRetryVmmsOdometer?: () => void;
  retryingVmmsOdometer?: boolean;
  showVmmsOdometerHandoff?: boolean;
}) {
  const status = getCustomerServiceStatus(booking);
  const arrival = formatArrivalTime(booking.arrivalTime);
  const tripAddOns = addOnDisplayItems(booking);
  return <>
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#f1f4fa] p-4">
      <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
        <SectionHeading>Booking details</SectionHeading>
        <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-4">
          <Detail label="Booking no." value={booking.bookingNo || 'Not recorded'} />
          <Detail label="Client" value={booking.client || 'Not recorded'} />
          <Detail label="Service" value={booking.service || 'Not recorded'} />
          <Detail label="Service date" value={formatPostServiceDate(booking.date)} />
        </div>
      </section>
      <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
        <SectionHeading>Payment</SectionHeading>
        <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-4">
          <div><p className="text-sm text-slate-600">Payment</p><div className="mt-1">{booking.paymentStatus ? <StatusBadge status={booking.paymentStatus} size="xs" variant="outline" /> : <span className="text-sm text-slate-500">Not recorded</span>}</div>{booking.paymentMethod && <p className="mt-1 text-sm text-slate-500">{booking.paymentMethod}</p>}</div>
          <Detail label="Amount paid" value={booking.amountPaid !== null && booking.amountPaid !== undefined ? formatAmount(booking.amountPaid) : 'Not recorded'} />
          <Detail label="Total service amount" value={formatAmount(booking.amountDue ?? booking.amount)} />
          <Detail label="Downpayment" value={numericAmount(booking.downpayment) > 0 ? formatAmount(booking.downpayment) : 'None recorded'} />
          <Detail label="Remaining balance" value={booking.remainingBalance != null ? formatAmount(booking.remainingBalance) : formatAmount(remainingBalance(booking.amount, booking.downpayment, booking.amountPaid))} />
        </div>
      </section>
      <DriverReport booking={booking} />
      {showVmmsOdometerHandoff && booking.vmmsOdometerHandoff && <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
        <SectionHeading>VMMMS odometer handoff</SectionHeading>
        <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-4">
          <Detail label="Outbox status" value={booking.vmmsOdometerHandoff.status} />
          <Detail label="Block reason" value={handoffReason(booking.vmmsOdometerHandoff.blockReason)} muted={!booking.vmmsOdometerHandoff.blockReason} />
          <Detail label="Attempts" value={String(booking.vmmsOdometerHandoff.attempts)} />
          <Detail label="Last HTTP status" value={booking.vmmsOdometerHandoff.lastStatusCode == null ? 'Not attempted' : String(booking.vmmsOdometerHandoff.lastStatusCode)} />
          {booking.vmmsOdometerHandoff.lastError && <Detail label="Last error" value={booking.vmmsOdometerHandoff.lastError} />}
          <Detail label="Delivered" value={formatDateTime(booking.vmmsOdometerHandoff.deliveredAt)} muted={!booking.vmmsOdometerHandoff.deliveredAt} />
        </div>
        {onRetryVmmsOdometer && booking.vmmsOdometerHandoff.retryAvailable && <button
          type="button"
          onClick={onRetryVmmsOdometer}
          disabled={retryingVmmsOdometer}
          className="mt-4 inline-flex h-9 items-center rounded-lg bg-[#1a1f6e] px-3 text-sm font-medium text-white hover:bg-[#11164f] disabled:cursor-not-allowed disabled:opacity-60"
        >{retryingVmmsOdometer ? 'Retrying...' : 'Retry VMMMS odometer delivery'}</button>}
      </section>}
      <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
        <SectionHeading>Completion</SectionHeading>
        <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-4">
          <Detail label="Arrival time" value={arrival !== '-' ? arrival : 'Not recorded'} muted={arrival === '-'} />
          <div><p className="text-sm text-slate-600">Status</p><div className="mt-1"><StatusBadge status={status} size="xs" variant="outline" /></div></div>
          <Detail label="Finalized" value={booking.finalized ? formatDateTime(booking.finalizedAt) : 'Not yet'} muted={!booking.finalized} />
        </div>
        <div className="mt-3 rounded-xl border-l-[3px] border-[#e8b800] bg-slate-50 p-3"><p className="text-sm text-slate-600">Completion notes</p><p className={`mt-1 break-words text-sm leading-relaxed ${booking.completionNotes ? 'text-slate-800' : 'text-slate-400'}`}>{booking.completionNotes || 'No notes recorded.'}</p></div>
      </section>
      {tripAddOns.length > 0 && (
        <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
          <SectionHeading>Trip add-ons</SectionHeading>
          <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {tripAddOns.map((item) => (
              <li key={item.name} className="flex items-center justify-between px-3 py-2 text-sm">
                <span className="text-slate-800">{item.name}{item.quantity > 1 ? ` × ${item.quantity}` : ''}</span>
                <span className="font-medium text-slate-900">{item.price === null ? 'Not priced' : formatAmount(item.price * item.quantity)}</span>
              </li>
            ))}
            {booking.addOnItems?.length ? (
              <li className="flex items-center justify-between bg-slate-50 px-3 py-2 text-sm font-semibold text-[#1a1f6e]">
                <span>Add-ons total</span><span>{formatAmount(booking.addOnTotal ?? 0)}</span>
              </li>
            ) : null}
          </ul>
        </section>
      )}
      {booking.issueReported && <section className="rounded-2xl border border-red-200 bg-red-50 p-4"><SectionHeading>Issue details</SectionHeading><p className="mt-3 text-sm leading-relaxed text-red-800">{booking.issueDetails || 'No details provided.'}</p></section>}
    </div>
    <footer className="flex shrink-0 justify-end border-t border-slate-200 bg-white px-4 py-3"><DialogClose className="inline-flex h-10 w-fit items-center whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">Close</DialogClose></footer>
  </>;
}

export default function CsPostService() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterTab>('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);
  const [selectedBooking, setSelectedBooking] = useState<CustomerServiceBooking | null>(null);
  const [viewBooking, setViewBooking] = useState<CustomerServiceBooking | null>(null);

  const [addOnQuantities, setAddOnQuantities] = useState<Record<string, number>>({});
  const [arrivalTime, setArrivalTime] = useState('');
  const [arrivalHour, setArrivalHour] = useState('');
  const [arrivalMinute, setArrivalMinute] = useState('');
  const [arrivalPeriod, setArrivalPeriod] = useState<'AM' | 'PM'>('AM');
  const [issueReported, setIssueReported] = useState(false);
  const [issueDetails, setIssueDetails] = useState('');
  const [completionNotes, setCompletionNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmFinalize, setConfirmFinalize] = useState(false);
  const [returning, setReturning] = useState(false);
  const [returnReason, setReturnReason] = useState('');
  const completionNotesValidation = useMemo(() => validateCompletionText(completionNotes), [completionNotes]);
  const issueDetailsValidation = useMemo(() => validateCompletionText(issueDetails), [issueDetails]);

  // Spec bms/0038: one page at a time from the server, with this page's filters and counts
  const list = usePostServicePage<CustomerServiceBooking>('cs', { search, tab: filter, dateFrom, dateTo }, currentPage, rowsPerPage, (error) => {
    toast.error('Unable to load Post-Service records', {
      description: getApiErrorMessage(error, 'Please try again.'),
    });
  });
  const { loading } = list;
  const loadBookings = list.reload;

  useEffect(() => {
    setCurrentPage(1);
  }, [search, filter, dateFrom, dateTo]);

  // A notification names its booking (spec bms/0021): list it and highlight its row, without opening it
  const [highlight, setHighlight] = useState('');
  useRecordTarget(({ recordNo }) => {
    if (!recordNo) return;
    setViewBooking(null);
    setFilter('All');
    setDateFrom('');
    setDateTo('');
    setSearch(recordNo);
    setCurrentPage(1);
    setHighlight(recordNo);
  });

  const totalPages = Math.max(1, Math.ceil(list.total / rowsPerPage));
  const safePage = list.page;
  const paginatedBookings = list.items;
  const postServiceKpis = [
    { label: 'Total Records', value: list.counts.total, icon: ClipboardList, color: '#1a1f6e' },
    { label: 'Pending Review', value: list.counts.pendingReview, icon: Clock3, color: '#f59e0b' },
    { label: 'Completed', value: list.counts.completed, icon: CheckCircle2, color: '#10b981' },
    { label: 'Issues Reported', value: list.counts.issues, icon: TriangleAlert, color: '#ef4444' },
  ];

  async function exportPDF() {
    try {
      const filteredBookings = await list.allFiltered();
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
        body: filteredBookings.map((booking) => [
          booking.bookingNo || '-', booking.client || '-', booking.service || '-', booking.date || '-',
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
      const filteredBookings = await list.allFiltered();
      await exportPostServiceExcel(filteredBookings.map((booking) => ({
        bookingNo: booking.bookingNo || '-',
        client: booking.client || '-',
        service: booking.service || '-',
        serviceDate: toPostServiceExcelDate(booking.date) || '-',
        payment: booking.paymentStatus || '-',
        amountPaid: booking.amountPaid == null ? null : numericAmount(booking.amountPaid),
        status: getCustomerServiceStatus(booking),
      })));
    } catch (error) {
      console.error('Failed to export post-service report to Excel', error);
      toast.error('Unable to export post-service report');
    }
  }

  function openCompletion(booking: CustomerServiceBooking) {
    setSelectedBooking(booking);
    setReturning(false);
    setReturnReason('');
    const quantities: Record<string, number> = {};
    for (const item of addOnDisplayItems(booking)) {
      quantities[item.name] = item.quantity;
    }
    setAddOnQuantities(quantities);
    const existingArrivalTime = booking.arrivalTime ? formatTimeOnly(booking.arrivalTime) : '';
    const timeParts = existingArrivalTime.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    setArrivalTime(existingArrivalTime);
    setArrivalHour(timeParts?.[1] ?? '');
    setArrivalMinute(timeParts?.[2] ?? '');
    setArrivalPeriod((timeParts?.[3]?.toUpperCase() as 'AM' | 'PM') ?? 'AM');
    setIssueReported(Boolean(booking.issueReported));
    setIssueDetails(booking.issueDetails || '');
    setCompletionNotes(booking.completionNotes || '');
  }

  function updateArrivalTime(hour: string, minute: string, period: 'AM' | 'PM') {
    const parsedHour = Number(hour);
    const parsedMinute = Number(minute);
    if (parsedHour >= 1 && parsedHour <= 12 && parsedMinute >= 0 && parsedMinute <= 59) {
      setArrivalTime(`${parsedHour}:${String(parsedMinute).padStart(2, '0')} ${period}`);
    } else {
      setArrivalTime('');
    }
  }

  function closeCompletion(force = false) {
    if (saving && !force) return;
    setConfirmFinalize(false);
    setReturning(false);
    setReturnReason('');
    setSelectedBooking(null);
  }

  function selectedAddOnUnits(quantities = addOnQuantities) {
    return Object.values(quantities).reduce((total, quantity) => total + quantity, 0);
  }

  function addOnUnitPrice(name: string) {
    return selectedBooking?.addOnItems?.find((item) => addOnNameKey(item.name) === addOnNameKey(name))?.price ??
      PROTECTIVE_MATERIALS.find((material) => addOnNameKey(material.name) === addOnNameKey(name))?.price ??
      0;
  }

  function addOnTotalCents(quantities = addOnQuantities) {
    return Object.entries(quantities).reduce(
      (total, [name, quantity]) => total + Math.round(addOnUnitPrice(name) * 100) * quantity,
      0,
    );
  }

  function toggleAddOn(name: string) {
    setAddOnQuantities((current) => {
      if (current[name]) {
        const next = { ...current };
        delete next[name];
        return next;
      }
      if (selectedAddOnUnits(current) >= MAX_POST_SERVICE_ADD_ON_UNITS) return current;
      return { ...current, [name]: 1 };
    });
  }

  function changeAddOnQuantity(name: string, delta: -1 | 1) {
    setAddOnQuantities((current) => {
      const quantity = current[name] ?? 0;
      if (delta > 0) {
        if (selectedAddOnUnits(current) >= MAX_POST_SERVICE_ADD_ON_UNITS) return current;
        return { ...current, [name]: quantity + 1 };
      }
      if (quantity <= 1) {
        const next = { ...current };
        delete next[name];
        return next;
      }
      return { ...current, [name]: quantity - 1 };
    });
  }

  /** The form's required details; shows what is missing. */
  function formIsValid() {
    if (!arrivalTime || (issueReported && !issueDetails.trim())) {
      toast.error('Complete the required details', {
        description: 'Enter the arrival time and issue details when applicable.',
      });
      return false;
    }
    if (completionNotesValidation.error || (issueReported && issueDetailsValidation.error)) {
      toast.error('Invalid trip completion text', {
        description: completionNotesValidation.error || issueDetailsValidation.error || undefined,
      });
      return false;
    }
    return true;
  }

  /** Saves the form. Saving never finalizes (spec bms/0039); it answers the record as now stored. */
  async function saveRecord(booking: CustomerServiceBooking) {
    const payload = {
      additionalMaterials: Object.entries(addOnQuantities).flatMap(([name, quantity]) =>
        Array.from({ length: quantity }, () => name),
      ),
      arrivalTime,
      issueReported,
      issueDetails: issueReported ? issueDetails.trim() : null,
      completionNotes: completionNotes.trim() || null,
      status: 'Completed',
    };
    const { data } = await api.put<CustomerServiceBooking>(`/post-service/${booking.bookingId ?? booking.id}`, payload);
    notifyBookingStatusUpdated(booking.bookingId ?? booking.id, 'Completed');
    return data;
  }

  /** A record changed or finalized by someone else: say so and show the list as it is now. */
  async function handleConflict(error: unknown) {
    const code = getApiErrorCode(error);
    if (code !== 'POST_SERVICE_FINALIZED' && code !== 'POST_SERVICE_CHANGED') return false;
    toast.error(code === 'POST_SERVICE_FINALIZED' ? 'This record is already finalized' : 'This record changed while you had it open', {
      description: code === 'POST_SERVICE_FINALIZED' ? 'It can no longer be changed.' : 'Open it again to see the latest details.',
    });
    setConfirmFinalize(false);
    setReturning(false);
    setReturnReason('');
    setSelectedBooking(null);
    await loadBookings();
    return true;
  }

  async function saveCompletion() {
    if (!selectedBooking || !formIsValid()) return;
    setSaving(true);
    try {
      await saveRecord(selectedBooking);
      toast.success('Post-service record saved', {
        description: `${selectedBooking.bookingNo ?? '-'} was updated. Finalize it once it is verified.`,
      });
      closeCompletion(true);
      await loadBookings();
    } catch (error: unknown) {
      if (!(await handleConflict(error))) {
        toast.error('Unable to save the record', { description: getApiErrorMessage(error, 'Please try again.') });
      }
    } finally {
      setSaving(false);
    }
  }

  /**
   * Saves the form as shown, then finalizes it with the version the save returned, so Customer
   * Service finalizes exactly what it verified. After this, nobody can change the record.
   */
  async function finalizeCompletion() {
    if (!selectedBooking || !formIsValid()) return;
    setSaving(true);
    try {
      const saved = await saveRecord(selectedBooking);
      const { data } = await api.post<CustomerServiceBooking>(`/post-service/${selectedBooking.bookingId ?? selectedBooking.id}/finalize`, { version: saved.version });
      toast.success('Post-service record finalized', {
        description: `${selectedBooking.bookingNo ?? '-'} is now ${getCustomerServiceStatus(data)} and can no longer be changed.`,
      });
      closeCompletion(true);
      await loadBookings();
    } catch (error: unknown) {
      if (!(await handleConflict(error))) {
        toast.error('Unable to finalize the record', { description: getApiErrorMessage(error, 'Please try again.') });
      }
    } finally {
      setSaving(false);
      setConfirmFinalize(false);
    }
  }

  async function returnForCorrection() {
    if (!selectedBooking) return;
    const reason = returnReason.trim();
    if (!reason) {
      toast.error('Enter a reason for returning this record');
      return;
    }
    setSaving(true);
    try {
      await api.post<CustomerServiceBooking>(`/post-service/${selectedBooking.bookingId ?? selectedBooking.id}/return`, {
        version: selectedBooking.version,
        reason,
      });
      toast.success('Post-service record returned to the Driver', {
        description: 'The Driver can correct the submission and send it again.',
      });
      closeCompletion(true);
      await loadBookings();
    } catch (error: unknown) {
      if (!(await handleConflict(error))) {
        toast.error('Unable to return the record', { description: getApiErrorMessage(error, 'Please try again.') });
      }
    } finally { setSaving(false); }
  }

  function calculateUpdatedAmount() {
    if (!selectedBooking) return 0;
    return (Math.round(numericAmount(selectedBooking.amount) * 100) + addOnTotalCents()) / 100;
  }

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-[#1a1f6e]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={WalletCards}
        title="POST-SERVICE"
        subtitle={<>Review and manage completed bookings, <span className="font-medium text-[#d4a72c]">payments, and service records</span></>}
        subtitleClassName="mt-1 text-sm text-slate-500"
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {postServiceKpis.map((kpi) => <KPICard key={kpi.label} label={kpi.label} value={kpi.value} icon={kpi.icon} iconColor={kpi.color} variant="dashboard-compact" />)}
      </div>

      <div className="flex flex-col lg:flex-row items-start justify-between gap-4 lg:items-center border border-b-0 border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
        <div className="relative w-full lg:max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
          <input
            type="text"
            placeholder="Search booking No. and client..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0a0f2e]/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">

          <FilterPanel activeCount={[filter !== 'All', Boolean(dateFrom || dateTo)].filter(Boolean).length} onClear={() => { setFilter('All'); setDateFrom(''); setDateTo(''); }}>
          <FilterSection title="Status"><FilterChoice options={FILTERS} value={filter} onChange={setFilter} ariaLabel="Filter by status" /></FilterSection>
          <FilterSection title="Date Range"><FilterDateRange from={dateFrom} to={dateTo} onFromChange={setDateFrom} onToChange={setDateTo} /></FilterSection>
        </FilterPanel>
            <ExportMenu options={[{ label: 'PDF', icon: FileText, onSelect: () => { void exportPDF(); } }, { label: 'Excel', icon: FileSpreadsheet, onSelect: () => { void exportExcel(); } }]} />

        </div>
      </div>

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
              {paginatedBookings.map((booking) => {
                const statusLabel = getCustomerServiceStatus(booking);
                return (
                  <tr key={`${filter}-${booking.bookingId || booking.id}`} ref={booking.bookingNo === highlight ? scrollToRow : undefined} aria-current={booking.bookingNo === highlight || undefined} className={booking.bookingNo === highlight ? highlightClass : 'hover:bg-slate-50'}>
                    <td className="px-3 py-2 font-mono font-medium text-slate-800">{booking.bookingNo || '-'}</td>
                    <td className="px-3 py-2 text-slate-900">{booking.client}</td>
                    <td className="px-3 py-2 text-slate-500">{booking.date || '-'}</td>
                    <td className="px-3 py-2">
                      {booking.paymentStatus ? <StatusBadge status={booking.paymentStatus} size="xs" variant="outline" /> : '-'}
                    </td>
                    <td className="px-3 py-2 text-slate-900">
                      {booking.amountPaid !== null && booking.amountPaid !== undefined ? formatAmount(booking.amountPaid) : '-'}
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge status={statusLabel} size="xs" variant="outline" />
                    </td>
                    <td className="px-3 py-2">
                      {/* A finalized record can only be viewed, so it needs no menu */}
                      {booking.finalized ? (
                        <button type="button" onClick={() => setViewBooking(booking)} aria-label={`View ${booking.bookingNo || 'record'}`} title="View"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/30">
                          <Eye size={16} aria-hidden="true" />
                        </button>
                      ) : (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100" aria-label="Booking actions">
                              <MoreVertical size={18} />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-fit min-w-0 whitespace-nowrap">
                            <DropdownMenuItem onClick={() => setViewBooking(booking)} className="cursor-pointer">
                              <Eye size={16} className="mr-2" /> View
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => openCompletion(booking)} className="cursor-pointer">
                              <Edit3 size={16} className="mr-2" /> Review and finalize
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </td>
                  </tr>
                );
              })}

              {!paginatedBookings.length && (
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

      <Dialog open={!!viewBooking} onOpenChange={() => setViewBooking(null)}>
        <DialogContent hideCloseButton aria-describedby={undefined} className="flex max-h-[90vh] w-[calc(100%-2rem)] max-w-[480px] flex-col gap-0 overflow-hidden rounded-2xl border-0 bg-white p-0 shadow-2xl sm:rounded-2xl">
          <ModalHeader title="Post-service record" closeLabel="Close post-service record" />
          {viewBooking && <PostServiceDetails booking={viewBooking} />}
        </DialogContent>
      </Dialog>

      {selectedBooking && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 px-4 py-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeCompletion();
          }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="trip-completion-title" className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <ModalHeader
              plain
              titleId="trip-completion-title"
              title="Trip completion"
              onClose={closeCompletion}
              closeLabel="Close trip completion"
            />

            <div className="max-h-[70vh] space-y-3 overflow-y-auto bg-[#f1f4fa] p-4">
              <section className="rounded-xl border border-slate-200/70 bg-white p-4">
                <SectionHeading>Booking details</SectionHeading>
                <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-3">
                  <Detail label="Booking no." value={selectedBooking.bookingNo || 'Not recorded'} />
                  <Detail label="Client" value={selectedBooking.client || 'Not recorded'} />
                  <Detail label="Service" value={selectedBooking.service || 'Not recorded'} />
                </div>
              </section>
              <section className="rounded-xl border border-slate-200/70 bg-white p-4">
                <SectionHeading>Payment</SectionHeading>
                <div className="mt-3 grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm text-slate-600">Payment method</p>
                    <p className="mt-1 text-base font-medium text-slate-900">{selectedBooking.reportedPaymentMethod || selectedBooking.requestedPaymentMethod || 'Not selected'}</p>
                    {selectedBooking.reportedPaymentMethod && <p className="mt-0.5 text-xs text-slate-500">As reported by the driver</p>}
                  </div>
                  <div>
                    <p className="text-sm text-slate-600">Booking amount</p>
                    <p className="mt-1 text-base font-medium text-slate-900">{formatCompletionAmount(selectedBooking.totalAmount ?? selectedBooking.amount)}</p>
                  </div>
                  <div>
                    <p className="text-sm text-slate-600">Downpayment</p>
                    <p className="mt-1 text-base font-medium text-slate-900">{numericAmount(selectedBooking.downpayment) > 0 ? formatCompletionAmount(selectedBooking.downpayment) : 'None recorded'}</p>
                  </div>
                  <div>
                    <p className="text-sm text-slate-600">Remaining balance</p>
                    <p className="mt-1 text-base font-semibold text-[#1a1f6e]">{formatCompletionAmount(remainingBalance(calculateUpdatedAmount(), selectedBooking.downpayment, selectedBooking.amountPaid))}</p>
                    {numericAmount(selectedBooking.amountPaid) > 0 && <p className="mt-0.5 text-xs text-slate-500">After {formatCompletionAmount(selectedBooking.amountPaid)} already collected</p>}
                  </div>
                </div>
              </section>

              <DriverReport booking={selectedBooking} />

              <section className="rounded-xl border border-slate-200/70 bg-white p-4">
                <div className="flex items-center gap-2">
                  <span className="h-4 w-[3px] rounded-full bg-[#e8b800]" aria-hidden="true" />
                  <h3 className="text-xs font-medium uppercase tracking-wider text-[#1a1f6e]">Add-ons</h3>
                </div>
                <p className="mt-2 text-sm text-slate-600">Select additional protective materials requested during the trip.</p>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {PROTECTIVE_MATERIALS.map((material) => {
                    const quantity = addOnQuantities[material.name] ?? 0;
                    const selected = quantity > 0;
                    const unitPriceCents = Math.round(addOnUnitPrice(material.name) * 100);
                    const displayedQuantity = quantity || 1;
                    return (
                      <div
                        key={material.name}
                        className={selected
                          ? 'flex min-w-0 items-center gap-2 rounded-lg border border-[#1a1f6e] bg-[#eef0fa] px-3 py-2.5'
                          : 'flex min-w-0 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5'}
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={selected}
                            disabled={!selected && selectedAddOnUnits() >= MAX_POST_SERVICE_ADD_ON_UNITS}
                            onChange={() => toggleAddOn(material.name)}
                            className="h-[18px] w-[18px] shrink-0 accent-[#1a1f6e]"
                          />
                          <span className="min-w-0 flex-1 text-sm text-slate-900">{material.name}</span>
                        </label>
                        {selected ? (
                          <div className="inline-flex h-8 shrink-0 items-center rounded-md border border-slate-300 bg-white">
                            <button
                              type="button"
                              aria-label={`Decrease ${material.name} quantity`}
                              onClick={() => changeAddOnQuantity(material.name, -1)}
                              className="h-7 w-7 rounded-l-md text-base text-[#1a1f6e] hover:bg-slate-100"
                            >
                              −
                            </button>
                            <span aria-live="polite" className="min-w-6 text-center text-sm text-slate-900">{quantity}</span>
                            <button
                              type="button"
                              aria-label={`Increase ${material.name} quantity`}
                              disabled={selectedAddOnUnits() >= MAX_POST_SERVICE_ADD_ON_UNITS}
                              onClick={() => changeAddOnQuantity(material.name, 1)}
                              className="h-7 w-7 rounded-r-md text-base text-[#1a1f6e] hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              +
                            </button>
                          </div>
                        ) : null}
                        <div className="shrink-0 text-right">
                          <span className="block text-sm font-medium text-[#1a1f6e]">
                            {formatCompletionAmount(unitPriceCents * displayedQuantity / 100)}
                          </span>
                          {selected && quantity > 1 ? (
                            <span className="block text-[10px] text-slate-500">{formatCompletionAmount(unitPriceCents / 100)} each</span>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-3 flex items-center justify-between text-sm font-semibold text-[#1a1f6e]">
                  <span>Selected add-ons total</span>
                  <span>{formatCompletionAmount(addOnTotalCents() / 100)}</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">Up to 50 total units.</p>
              </section>

              <section className="rounded-xl border border-slate-200/70 bg-white p-4">
                <div className="mb-3 flex items-center gap-2">
                  <span className="h-4 w-[3px] rounded-full bg-[#e8b800]" aria-hidden="true" />
                  <h3 className="text-xs font-medium uppercase tracking-wider text-[#1a1f6e]">
                    Arrival time <span className="text-red-600">*</span>
                  </h3>
                </div>
                <div id="arrivalTime" className="flex flex-wrap items-center gap-2" role="group" aria-label="Arrival time">
                  <input
                    type="number"
                    min="1"
                    max="12"
                    inputMode="numeric"
                    value={arrivalHour}
                    onChange={(event) => {
                      setArrivalHour(event.target.value);
                      updateArrivalTime(event.target.value, arrivalMinute, arrivalPeriod);
                    }}
                    placeholder="HH"
                    aria-label="Arrival hour"
                    className="h-10 w-[70px] rounded-lg border border-slate-300 bg-white px-2 text-center text-sm text-slate-900 outline-none focus:border-[#1a1f6e] focus:ring-2 focus:ring-[#1a1f6e]/20"
                  />
                  <span className="text-base font-medium text-slate-600" aria-hidden="true">:</span>
                  <input
                    type="number"
                    min="0"
                    max="59"
                    inputMode="numeric"
                    value={arrivalMinute}
                    onChange={(event) => {
                      setArrivalMinute(event.target.value);
                      updateArrivalTime(arrivalHour, event.target.value, arrivalPeriod);
                    }}
                    placeholder="MM"
                    aria-label="Arrival minute"
                    className="h-10 w-[70px] rounded-lg border border-slate-300 bg-white px-2 text-center text-sm text-slate-900 outline-none focus:border-[#1a1f6e] focus:ring-2 focus:ring-[#1a1f6e]/20"
                  />
                  <div className="inline-flex h-10 overflow-hidden rounded-lg border border-slate-300" role="group" aria-label="AM or PM">
                    {(['AM', 'PM'] as const).map((period) => (
                      <button
                        key={period}
                        type="button"
                        aria-pressed={arrivalPeriod === period}
                        onClick={() => {
                          setArrivalPeriod(period);
                          updateArrivalTime(arrivalHour, arrivalMinute, period);
                        }}
                        className={arrivalPeriod === period
                          ? 'h-10 min-w-[48px] bg-[#030848] px-3 text-sm font-medium text-white'
                          : 'h-10 min-w-[48px] bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50'}
                      >
                        {period}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              <section className="rounded-xl border border-slate-200/70 bg-white p-4">
                <div className="mb-3 flex items-center gap-2">
                  <span className="h-4 w-[3px] rounded-full bg-[#e8b800]" aria-hidden="true" />
                  <h3 className="text-xs font-medium uppercase tracking-wider text-[#1a1f6e]">Trip notes</h3>
                </div>
                <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
                  <input
                    type="checkbox"
                    checked={issueReported}
                    onChange={(event) => setIssueReported(event.target.checked)}
                    className="h-[18px] w-[18px] shrink-0 accent-amber-700"
                  />
                  <TriangleAlert size={16} className="shrink-0 text-amber-700" aria-hidden="true" />
                  <span>Issues happened during the trip</span>
                </label>

                {issueReported && (
                  <div className="mt-3">
                    <label htmlFor="issueDetails" className="mb-1.5 block text-sm font-medium text-slate-700">
                      Issue details <span className="text-red-600">*</span>
                    </label>
                    <Textarea
                      id="issueDetails"
                      value={issueDetails}
                      onChange={(event) => setIssueDetails(event.target.value)}
                      placeholder="Describe what happened during the trip..."
                      rows={3}
                      aria-invalid={Boolean(issueDetailsValidation.error)}
                      className={issueDetailsValidation.error
                        ? 'w-full rounded-lg border-slate-300 bg-white text-sm text-slate-900 border-red-500 focus-visible:ring-red-500'
                        : 'w-full rounded-lg border-slate-300 bg-white text-sm text-slate-900'}
                    />
                    <div className="mt-1 flex items-start justify-between gap-3">
                      <p className="text-sm text-red-600">{issueDetailsValidation.error}</p>
                      <span className={issueDetailsValidation.wordCount > COMPLETION_TEXT_MAX_WORDS ? 'text-sm font-medium text-red-600' : 'text-xs text-slate-500'}>
                        {issueDetailsValidation.wordCount} / {COMPLETION_TEXT_MAX_WORDS} words
                      </span>
                    </div>
                  </div>
                )}

                <div className="mt-3">
                  <label htmlFor="completionNotes" className="mb-1.5 block text-sm font-medium text-slate-700">Completion notes</label>
                  <Textarea
                    id="completionNotes"
                    value={completionNotes}
                    onChange={(event) => setCompletionNotes(event.target.value)}
                    placeholder="Add any final notes for the operations team..."
                    rows={3}
                    aria-invalid={Boolean(completionNotesValidation.error)}
                    className={completionNotesValidation.error
                      ? 'w-full rounded-lg border-slate-300 text-sm text-slate-900 border-red-500 focus-visible:ring-red-500'
                      : 'w-full rounded-lg border-slate-300 text-sm text-slate-900'}
                  />
                  <div className="mt-1 flex items-start justify-between gap-3">
                    <p className="text-sm text-red-600">{completionNotesValidation.error}</p>
                    <span className={completionNotesValidation.wordCount > COMPLETION_TEXT_MAX_WORDS ? 'text-sm font-medium text-red-600' : 'text-xs text-slate-500'}>
                      {completionNotesValidation.wordCount} / {COMPLETION_TEXT_MAX_WORDS} words
                    </span>
                  </div>
                </div>
              </section>

            </div>

            {confirmFinalize ? (
              <div className="shrink-0 border-t border-amber-200 bg-amber-50 px-4 py-3">
                <p className="text-sm font-medium text-amber-900">Finalize this record? It can no longer be changed by anyone.</p>
                <p className="mt-0.5 text-xs text-amber-800">
                  {issueReported ? 'The record keeps showing Issue Reported.' : 'The record will show Completed.'} The booking then moves to Daily Sales for collection.
                </p>
                <div className="mt-3 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmFinalize(false)}
                    disabled={saving}
                    className="inline-flex h-10 w-fit items-center whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => { void finalizeCompletion(); }}
                    disabled={saving}
                    className="inline-flex h-10 w-fit items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#030848] px-4 text-sm font-medium text-white hover:bg-[#151b4f] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {saving ? 'Finalizing...' : <><CheckCircle2 size={16} /> Yes, finalize</>}
                  </button>
                </div>
              </div>
            ) : returning ? (
              <div className="shrink-0 border-t border-amber-200 bg-amber-50 px-4 py-3">
                <label htmlFor="returnReason" className="mb-1.5 block text-sm font-medium text-amber-950">
                  Reason for returning to the Driver <span className="text-red-600">*</span>
                </label>
                <Textarea
                  id="returnReason"
                  value={returnReason}
                  onChange={(event) => setReturnReason(event.target.value)}
                  placeholder="Explain what the Driver needs to correct."
                  rows={2}
                  maxLength={500}
                  className="w-full rounded-lg border-slate-300 bg-white text-sm text-slate-900"
                />
                <p className="mt-1 text-xs text-amber-900">The current submission will remain unchanged; unsaved CS edits will not be saved.</p>
                <div className="mt-3 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => { setReturning(false); setReturnReason(''); }}
                    disabled={saving}
                    className="inline-flex h-10 w-fit items-center whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => { void returnForCorrection(); }}
                    disabled={saving || !returnReason.trim()}
                    className="inline-flex h-10 w-fit items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-amber-700 px-4 text-sm font-medium text-white hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {saving ? 'Returning...' : 'Return to Driver'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex shrink-0 justify-end gap-2 border-t border-slate-200 bg-white px-4 py-3">
                <button
                  type="button"
                  onClick={() => closeCompletion()}
                  className="inline-flex h-10 w-fit items-center whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => { void saveCompletion(); }}
                  disabled={saving}
                  className="inline-flex h-10 w-fit items-center whitespace-nowrap rounded-lg border border-[#030848] bg-white px-4 text-sm font-medium text-[#030848] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save'}
                </button>
                {selectedBooking.submittedAt ? (
                  <button
                    type="button"
                    onClick={() => setReturning(true)}
                    disabled={saving}
                    className="inline-flex h-10 w-fit items-center whitespace-nowrap rounded-lg border border-amber-700 bg-white px-4 text-sm font-medium text-amber-800 hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Return for correction
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => { if (formIsValid()) setConfirmFinalize(true); }}
                  disabled={saving}
                  className="inline-flex h-10 w-fit items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#030848] px-4 text-sm font-medium text-white hover:bg-[#151b4f] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <CheckCircle2 size={16} /> Finalize
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
