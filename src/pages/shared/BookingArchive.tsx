import { useState } from 'react';
import { Eye } from 'lucide-react';
import { toast } from '../../lib/toast';
import type { Booking } from '../../lib/types';
import { usePagedList } from '../../lib/paged-list';
import { FilterDateRange, FilterPanel, FilterSection } from '../../components/ui/FilterPanel';
import TablePagination from '../../components/ui/TablePagination';
import BookingDetailsDialog from '../../components/booking/BookingDetailsDialog';
import { SearchInput } from '../../components/ui/ListSearchFilters';

type ArchivedBooking = Booking & {
  archivedAt: string;
  archiveBusinessDate: string;
  archivedBy: string;
};

function formatArchivedAt(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('en-PH', {
      timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short',
    }).format(date);
}

export default function BookingArchive() {
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);
  const [viewBooking, setViewBooking] = useState<Booking | null>(null);

  const list = usePagedList<ArchivedBooking, Record<string, never>>(
    '/booking/archive/page',
    { search, dateFrom, dateTo },
    currentPage,
    rowsPerPage,
    {},
    () => toast.error('Unable to load archived bookings. Please try again.'),
  );
  const totalPages = Math.max(1, Math.ceil(list.total / rowsPerPage));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <SearchInput
          value={search}
          onChange={(value) => { setSearch(value); setCurrentPage(1); }}
          placeholder="Search booking no. or client..."
        />
        <div className="flex flex-wrap items-center gap-3">
          <FilterPanel activeCount={dateFrom || dateTo ? 1 : 0} onClear={() => { setDateFrom(''); setDateTo(''); setCurrentPage(1); }}>
            <FilterSection title="Date Range"><FilterDateRange from={dateFrom} to={dateTo} onFromChange={(value) => { setDateFrom(value); setCurrentPage(1); }} onToChange={(value) => { setDateTo(value); setCurrentPage(1); }} /></FilterSection>
          </FilterPanel>
          <p className="text-sm text-slate-500">{list.total} archived bookings</p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="w-full overflow-x-auto">
          <table className="min-w-[900px] w-full table-auto text-sm">
            <thead>
              <tr className="bg-[#1a1f6e]">
                {['Booking No.', 'Client', 'Service', 'Service Date', 'Archived At', 'Archived By', 'Actions'].map((heading) => (
                  <th key={heading} className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-white">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.items.map((booking) => (
                <tr key={booking.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-3 py-3 font-mono">{booking.bookingNo ?? '-'}</td>
                  <td className="px-3 py-3">{booking.client}</td>
                  <td className="px-3 py-3">{booking.service}</td>
                  <td className="whitespace-nowrap px-3 py-3">{booking.archiveBusinessDate}</td>
                  <td className="whitespace-nowrap px-3 py-3">{formatArchivedAt(booking.archivedAt)}</td>
                  <td className="px-3 py-3">{booking.archivedBy === 'SYSTEM' ? 'System' : booking.archivedBy}</td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <button
                      type="button"
                      onClick={() => setViewBooking(booking)}
                      aria-label={`View ${booking.bookingNo ?? 'booking'}`}
                      title="View booking"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/30"
                    >
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
              {list.items.length === 0 && (
                <tr><td colSpan={7} className="px-3 py-12 text-center text-slate-400">No archived bookings found</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={list.page}
          totalPages={totalPages}
          totalItems={list.total}
          pageSize={rowsPerPage}
          onPageChange={setCurrentPage}
          onPageSizeChange={(size) => { setRowsPerPage(size); setCurrentPage(1); }}
        />
      </div>

      <BookingDetailsDialog booking={viewBooking} onClose={() => setViewBooking(null)} />
    </div>
  );
}
