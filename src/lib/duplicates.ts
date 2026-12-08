import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { confirm } from '../components/shared/confirm/confirm';

// Spec bms/0071: bookings that look like the same client booking twice.

export type DuplicateBooking = {
  id: string;
  bookingNo: string;
  client: string;
  date: string;
  preferredTime: string | null;
  pickupAddress: string | null;
  contact: string | null;
  email: string | null;
  status: string;
};

/** Each flagged booking's matches, refreshed every 30 s while the tab is visible. */
export function useDuplicates() {
  const [duplicates, setDuplicates] = useState<Record<string, DuplicateBooking[]>>({});

  const reload = useCallback(async () => {
    if (document.visibilityState !== 'visible') return;
    try {
      const { data } = await api.get<{ items: Record<string, DuplicateBooking[]> }>('/booking/duplicates');
      setDuplicates(data.items ?? {});
    } catch (reason) {
      console.error('Failed to load possible duplicates', reason);
    }
  }, []);

  useEffect(() => {
    void reload();
    const timer = window.setInterval(() => void reload(), 30_000);
    window.addEventListener('focus', reload);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', reload);
    };
  }, [reload]);

  return { duplicates, reload };
}

/** Warn only: whoever assigns a flagged booking confirms first. */
export async function confirmDuplicate(others?: DuplicateBooking[]) {
  if (!others?.length) return true;
  return confirm({
    title: 'This may be a duplicate booking',
    description: `It matches ${others.map((item) => item.bookingNo).join(', ')}: same client, date and pickup address. Check with Customer Support so two trucks aren’t sent by mistake.`,
    confirmText: 'Assign anyway',
    tone: 'warning',
  });
}
