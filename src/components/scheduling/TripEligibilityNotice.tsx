import { useEffect, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { api } from '../../lib/api';

type Result = { status: 'disabled' | 'eligible' | 'restricted' | 'unverified'; message?: string };

/** "7:30 AM" -> "07:30"; empty when it isn't a whole time yet. */
function to24Hour(value: string) {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(value.trim());
  if (!match) return '';
  const hour = (Number(match[1]) % 12) + (match[3].toUpperCase() === 'PM' ? 12 : 0);
  return `${String(hour).padStart(2, '0')}:${match[2]}`;
}

/**
 * Spec bms/0083: number coding preview for the chosen truck and dispatch time.
 * Laid over the free space beside the field title, so showing it moves nothing.
 * Advisory only: the server checks again when the assignment is saved.
 */
export default function TripEligibilityNotice({ bookingId, vehicleId, time, onRestricted }: {
  bookingId: string; vehicleId: string; time: string;
  /** True while the chosen truck and time are known to break number coding. */
  onRestricted: (restricted: boolean) => void;
}) {
  const [result, setResult] = useState<Result | null>(null);
  const dispatchTime = to24Hour(time);
  // Spec bms/0072: assignments stay allowed while the VMMMS maintenance feed is old, but say so
  const [feedStale, setFeedStale] = useState(false);
  useEffect(() => {
    let cancelled = false;
    api.get<{ feed?: { stale: boolean } }>('/scheduling/maintenance-reviews')
      .then(({ data }) => { if (!cancelled) setFeedStale(data?.feed?.stale === true); })
      .catch(() => { /* no note when the feed status cannot be read */ });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    setResult(null);
    if (!vehicleId || !dispatchTime) return;
    // A late answer for an earlier choice is ignored.
    let cancelled = false;
    api.get<Result>(`/scheduling/${bookingId}/trip-eligibility`, { params: { vehicleId, dispatchTime } })
      .then(({ data }) => { if (!cancelled) setResult(data); })
      .catch(() => { if (!cancelled) setResult({ status: 'unverified', message: 'Number coding could not be checked. It is checked again when you confirm.' }); });
    return () => { cancelled = true; };
  }, [bookingId, vehicleId, dispatchTime]);

  const restricted = result?.status === 'restricted';
  useEffect(() => {
    onRestricted(restricted);
    return () => onRestricted(false);
  }, [restricted, onRestricted]);

  if (!result || (result.status !== 'restricted' && result.status !== 'unverified')) {
    if (!feedStale || !vehicleId) return null;
    return (
      <span role="status" className="absolute left-16 right-0 top-1/2 flex -translate-y-1/2 items-center gap-1 text-[11px] font-medium leading-[13px] text-amber-700">
        <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Maintenance schedule not recently verified.
      </span>
    );
  }
  // The note ends at the reason; the next step is plain from the disabled button.
  const message = result.status === 'restricted' ? result.message?.replace(/\s*Choose another truck.*$/, '') : result.message;
  return (
    <span role="alert" className="absolute left-16 right-0 top-1/2 flex -translate-y-1/2 items-center gap-1 text-[11px] font-medium leading-[13px] text-red-700">
      <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {message}
    </span>
  );
}
