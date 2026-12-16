import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';

/** `record` is a booking id, `recordNo` its number, `id` an approval request (spec bms/0021). */
export type RecordTarget = { record: string; recordNo: string; id: string };

/** How the row a notification points to stands out in its table. */
export const highlightClass = 'bg-amber-100 [&>td:first-child]:shadow-[inset_4px_0_0_#eab308]';
/** A row `ref` that brings that row into view when it first appears. */
export const scrollToRow = (row: HTMLElement | null) => row?.scrollIntoView({ block: 'center' });

/**
 * Calls `open` once for the record a notification link names, then takes it off the address so a
 * refresh doesn't reopen it, and clicking the same notification again does.
 */
export function useRecordTarget(open: (target: RecordTarget) => void) {
  const [params, setParams] = useSearchParams();
  const record = params.get('record') ?? '';
  const recordNo = params.get('recordNo') ?? '';
  const id = params.get('id') ?? '';
  useEffect(() => {
    if (!record && !recordNo && !id) return;
    setParams((current) => {
      const next = new URLSearchParams(current);
      ['record', 'recordNo', 'id'].forEach((key) => next.delete(key));
      return next;
    }, { replace: true });
    open({ record, recordNo, id });
  }, [record, recordNo, id]); // eslint-disable-line react-hooks/exhaustive-deps
}
