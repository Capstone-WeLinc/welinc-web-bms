import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from '../lib/toast';
import { api } from '../lib/api';

export type CrewLeaveConflict = {
  bookingUuid: string;
  serviceDate: string;
  dispatchTime: string | null;
  crewType: string;
  crewId: string;
  crewName: string;
  kind: string;
  requestId: string;
  requestStatus: string;
  bookingNo?: string;
  client?: string;
};

const REFRESH_MS = 15_000;

export function useCrewLeaveConflicts() {
  const [crewConflicts, setCrewConflicts] = useState<CrewLeaveConflict[]>([]);
  const inFlight = useRef(false);
  const failureShown = useRef(false);

  const refreshCrewConflicts = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const { data } = await api.get<CrewLeaveConflict[]>('/crew-leave/conflicts');
      if (!Array.isArray(data)) throw new Error('The server returned an invalid crew-conflict list.');
      setCrewConflicts(data);
      failureShown.current = false;
    } catch (error) {
      if (!failureShown.current) {
        console.error('Failed to load crew leave conflicts', error);
        toast.error('Unable to load crew leave conflicts.');
        failureShown.current = true;
      }
    } finally {
      inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void refreshCrewConflicts();
    };
    void refreshCrewConflicts();
    const timer = window.setInterval(refreshWhenVisible, REFRESH_MS);
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [refreshCrewConflicts]);

  return { crewConflicts, refreshCrewConflicts };
}
