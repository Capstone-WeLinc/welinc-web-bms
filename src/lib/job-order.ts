import type { ApiJobOrder } from './api-shapes';
import { api } from './api';
import type { JobOrder } from './types';
import { eligibleJobOrderRows } from './job-order-eligibility';

type NewJobOrder = Pick<JobOrder, 'bookingId' | 'bookingNo' | 'client' | 'serviceDate' | 'truck' | 'team' | 'totalAmount' | 'paymentStatus' | 'status'>;

export function normalizeApiJobOrders(value: unknown): JobOrder[] {
  if (!Array.isArray(value)) return [];
  return value.map((item: ApiJobOrder) => ({
    ...item,
    id: String(item.id || ''),
    jobOrderNo: item.jobOrderNo,
    bookingId: item.bookingId || item.booking_id,
    bookingNo: item.bookingNo || item.booking_no,
    client: item.client || '',
    serviceDate: item.serviceDate || item.date || '',
    truck: item.truck || item.vehicle?.plateNumber || item.vehicle?.plate || '-',
    team: item.team || item.driver?.fullName || item.driver?.name || '-',
    totalAmount: String(item.totalAmount ?? item.amount ?? '0'),
    paymentStatus: item.paymentStatus || 'Pending',
    status: String(item.status || '').toLowerCase() === 'distributed' ? 'Distributed' : 'Pending',
  }));
}

/**
 * Spec bms/0042: the Job Order page's rows from GET /job-order/page, with each one's amount and
 * payment status from its post-service record (only the rows' own, 1000 bookings at a time), merged
 * exactly as the whole lists used to be. Without the post-service records the rows keep their own.
 */
export async function withPostService<T extends { booking?: { id: string; status?: string } }>(items: T[]): Promise<(JobOrder & { booking?: T['booking'] })[]> {
  // The backend is authoritative, but keep stale or cached responses from rendering an order
  // after Flow A has moved its Booking into the reschedule queue.
  const eligibleItems = eligibleJobOrderRows(items);
  const ids = eligibleItems.map((item) => item.booking?.id).filter((id): id is string => Boolean(id));
  const batches: string[][] = [];
  for (let start = 0; start < ids.length; start += 1000) batches.push(ids.slice(start, start + 1000));
  const work = await Promise.all(batches.map((batch) => api.post<Array<{ bookingId: string; amount: number | null; paymentStatus: string }>>('/post-service/for-bookings', { bookingUuids: batch })))
    .then((answers) => answers.flatMap((answer) => answer.data), () => [] as Array<{ bookingId: string; amount: number | null; paymentStatus: string }>);
  const byBooking = new Map(work.map((item) => [item.bookingId, item]));
  return normalizeApiJobOrders(eligibleItems).map((order) => {
    const outcome = byBooking.get(order.bookingId);
    return outcome ? { ...order, totalAmount: String(outcome.amount ?? 0), paymentStatus: outcome.paymentStatus } : order;
  });
}

export async function createJobOrder(input: NewJobOrder): Promise<JobOrder> {
  const { data } = await api.post<JobOrder>('/job-order', input);
  return data;
}
