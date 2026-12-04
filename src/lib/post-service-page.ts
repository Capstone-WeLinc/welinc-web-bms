import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';

/**
 * Spec bms/0038: the Admin and CS Post-Service pages ask the server for one page of their list
 * (GET /post-service/page), with their tab, search and date filters and the four counts, instead of
 * downloading every record and filtering it in the browser. `rules` picks the search rule (Admin as
 * typed, CS trimmed). Spec bms/0039: the tabs are All, Pending Review, Completed and Issue Reported.
 */
export type PostServiceTab = 'All' | 'Pending Review' | 'Returned' | 'Completed' | 'Issue Reported';
export interface PostServiceCounts { total: number; pendingReview: number; completed: number; issues: number }
export interface PostServiceFilters { search: string; tab: PostServiceTab; dateFrom: string; dateTo: string }

interface PageAnswer<T> { items: T[]; total: number; page: number; counts: PostServiceCounts }

/** The page's "All rows" choice is Number.MAX_SAFE_INTEGER rows. */
const pageSizeParam = (pageSize: number) => (pageSize >= Number.MAX_SAFE_INTEGER ? 'all' : String(pageSize));

function params(rules: 'admin' | 'cs', filters: PostServiceFilters, page: number, pageSize: number) {
  return {
    rules, tab: filters.tab, search: filters.search, page, pageSize: pageSizeParam(pageSize),
    ...(filters.dateFrom ? { dateFrom: filters.dateFrom } : {}), ...(filters.dateTo ? { dateTo: filters.dateTo } : {}),
  };
}

/** Waits until the value has stopped changing for `ms`, so typing a search sends one request. */
function useSettled<T>(value: T, ms: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), ms);
    return () => window.clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

export function usePostServicePage<T>(
  rules: 'admin' | 'cs',
  filters: PostServiceFilters,
  page: number,
  pageSize: number,
  onError: (error: unknown) => void,
) {
  const search = useSettled(filters.search, 250);
  const [answer, setAnswer] = useState<PageAnswer<T>>({ items: [], total: 0, page: 1, counts: { total: 0, pendingReview: 0, completed: 0, issues: 0 } });
  // The whole-page spinner shows on the first load and after a save, as before; moving between pages and filters doesn't.
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const current = { ...filters, search };

  const load = useCallback(async (spinner: boolean) => {
    const id = ++requestId.current;
    if (spinner) setLoading(true);
    try {
      const { data } = await api.get<PageAnswer<T>>('/post-service/page', { params: params(rules, current, page, pageSize) });
      if (id === requestId.current) setAnswer(data);
    } catch (error) {
      if (id === requestId.current) {
        setAnswer({ items: [], total: 0, page: 1, counts: { total: 0, pendingReview: 0, completed: 0, issues: 0 } });
        onErrorRef.current(error);
      }
    } finally {
      if (id === requestId.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rules, search, filters.tab, filters.dateFrom, filters.dateTo, page, pageSize]);

  useEffect(() => { void load(false); }, [load]);

  /** Every row the filters match (exports). */
  const allFiltered = useCallback(async () => {
    const { data } = await api.get<PageAnswer<T>>('/post-service/page', { params: params(rules, { ...filters }, 1, Number.MAX_SAFE_INTEGER) });
    return data.items;
  }, [rules, filters]);

  return { ...answer, loading, reload: () => load(true), allFiltered };
}
