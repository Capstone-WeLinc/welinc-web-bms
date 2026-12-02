import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { api } from './api';

/**
 * A list page that asks the server for the page it shows (spec bms/0041): its filters, the page and
 * the page size go to `path`, which answers with `items`, `total`, the `page` it served and `counts`.
 * The search waits 250 ms after typing stops, so each keystroke isn't a request. The page's "All rows"
 * choice (Number.MAX_SAFE_INTEGER rows) is sent as pageSize=all.
 */
export interface PagedAnswer<T, C> { items: T[]; total: number; page: number; counts: C }

function useSettled<T>(value: T, ms: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), ms);
    return () => window.clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

export function usePagedList<T, C, E extends object = Record<never, never>>(
  path: string,
  filters: { search: string } & Record<string, string>,
  page: number,
  pageSize: number,
  emptyCounts: C,
  onError?: (error: unknown) => void,
) {
  const search = useSettled(filters.search, 250);
  // Any other fields the server answers with (E) are passed on as they come (spec bms/0042)
  const [answer, setAnswer] = useState<PagedAnswer<T, C> & Partial<E>>({ items: [], total: 0, page: 1, counts: emptyCounts } as PagedAnswer<T, C> & Partial<E>);
  const requestId = useRef(0);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const params = JSON.stringify({ ...filters, search, page, pageSize: pageSize >= Number.MAX_SAFE_INTEGER ? 'all' : String(pageSize) });

  /** Asks again for the page shown (after a change, on a timer, on focus). */
  const refresh = useCallback(async () => {
    const id = ++requestId.current;
    try {
      const { data } = await api.get<PagedAnswer<T, C> & Partial<E>>(path, { params: JSON.parse(params) });
      if (id === requestId.current) setAnswer(data);
    } catch (error) {
      if (id === requestId.current) onErrorRef.current?.(error);
    }
  }, [path, params]);

  useEffect(() => { void refresh(); }, [refresh]);

  /** Changes the rows shown until the next answer (e.g. an optimistic update). */
  const setItems: Dispatch<SetStateAction<T[]>> = useCallback((next) => {
    setAnswer((current) => ({ ...current, items: typeof next === 'function' ? (next as (items: T[]) => T[])(current.items) : next }));
  }, []);

  return { ...answer, refresh, setItems };
}
