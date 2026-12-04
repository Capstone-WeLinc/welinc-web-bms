import { useEffect, useState } from 'react';
import { api } from './api';

// Spec bms/0057: repairs VRMS runs, as the dispatch service gives them to the office.

export type AffectedTrip = {
  bookingUuid: string;
  bookingNumber: string | null;
  jobOrderNumber: string | null;
  serviceDate: string;
  vehicleId: string;
  plateNumber: string;
  repairTicketNumber: string;
  repairStatusLabel: string;
  expectedReturnAt: string | null;
  label: string;
};

export type ActiveRepair = {
  repairTicketNumber: string;
  repairStatusLabel: string;
  reason: string;
  issuesResolved: number;
  issuesTotal: number;
  expectedReturnAt: string | null;
};

export type Expedite = {
  requestId: string;
  vehicleId: string;
  jobOrderNumber: string;
  reason: string;
  neededBy: string | null;
  repairTicketNumber: string | null;
  sendStatus: 'PENDING' | 'SENT' | 'FAILED';
  lastError: string | null;
  decision: 'WAITING' | 'ACCEPTED' | 'DECLINED' | null;
  decisionReason: string | null;
  priority: string | null;
  expectedReturnAt: string | null;
  createdAt: string;
};

export const repairDate = (value: string | null) =>
  value
    ? new Date(value).toLocaleDateString('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric' })
    : 'Not known yet';

export function expediteState(item: Expedite) {
  if (item.sendStatus === 'FAILED') return `Not sent (${item.lastError ?? 'unknown error'})`;
  if (item.sendStatus === 'PENDING') return 'Sending to VRMS';
  if (item.decision === 'ACCEPTED') return 'Accepted';
  if (item.decision === 'DECLINED') return 'Declined';
  return 'Waiting for VRMS';
}

/** The affected trips by booking id, refreshed every 30 s while the tab is visible. */
export function useAffectedRepairs() {
  const [repairs, setRepairs] = useState<Record<string, AffectedTrip>>({});
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const { data } = await api.get<{ items: AffectedTrip[] }>('/dispatch/repairs/affected');
        if (!active) return;
        setRepairs(Object.fromEntries(data.items.map((item) => [item.bookingUuid, item])));
        setError(false);
      } catch (reason) {
        console.error('Failed to load affected repairs', reason);
        if (active) setError(true);
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30_000);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  return { repairs, error };
}
