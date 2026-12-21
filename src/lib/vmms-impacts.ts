import { useEffect, useState } from 'react';
import { api } from './api';

export type VmmsWorkImpact = {
  bookingUuid: string;
  vehicleId: string;
  plateNumber: string | null;
  cause: string;
  serviceDate: string;
  windowEnd: string | null;
  reason: string;
};

export function useVmmsImpactMap(bookingUuids: string[]) {
  const ids = [...new Set(bookingUuids.filter(Boolean))].sort();
  const idsKey = ids.join(',');
  const [impacts, setImpacts] = useState<Record<string, VmmsWorkImpact>>({});
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    let requestId = 0;
    const refresh = async () => {
      if (document.visibilityState !== 'visible') return;
      if (!idsKey) {
        setImpacts({});
        setError(false);
        return;
      }
      const currentRequest = ++requestId;
      try {
        const { data } = await api.get<VmmsWorkImpact[]>('/dispatch/vmms-impacts', {
          params: { bookingUuids: idsKey },
        });
        if (active && currentRequest === requestId) {
          setImpacts(Object.fromEntries(data.map((impact) => [impact.bookingUuid, impact])));
          setError(false);
        }
      } catch (reason) {
        if (active && currentRequest === requestId) {
          console.error('Failed to load VMMMS work impacts', reason);
          setError(true);
        }
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [idsKey]);

  return { impacts, error };
}
