import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router';

export const FILTER_KEYS = [
  'q',
  'venue',
  'category',
  'from',
  'to',
  'minPrice',
  'maxPrice',
] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];
export type EventFilters = Record<FilterKey, string>;

/**
 * The dashboard's filters and page, stored in the URL so any view can be
 * bookmarked, shared or reloaded. Changing a filter goes back to page 1.
 */
export function useEventFilters() {
  const [params, setParams] = useSearchParams();
  // React Router's functional updater sees the params of the last render, so two updates in
  // one tick (e.g. two debounced inputs) would overwrite each other. Build on the latest instead.
  const latest = useRef(params);
  useEffect(() => {
    latest.current = params;
  }, [params]);
  const update = useCallback(
    (change: (next: URLSearchParams) => void, options?: { replace?: boolean }) => {
      const next = new URLSearchParams(latest.current);
      change(next);
      latest.current = next;
      setParams(next, options);
    },
    [setParams],
  );

  const filters = useMemo(
    () =>
      Object.fromEntries(FILTER_KEYS.map((key) => [key, params.get(key) ?? ''])) as EventFilters,
    [params],
  );
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1);
  const hasFilters = FILTER_KEYS.some((key) => filters[key] !== '');

  const setFilter = useCallback(
    (key: FilterKey, value: string) =>
      update(
        (next) => {
          if (value.trim()) next.set(key, value.trim());
          else next.delete(key);
          next.delete('page');
        },
        { replace: true },
      ),
    [update],
  );

  const setPage = useCallback(
    (nextPage: number) =>
      update((next) => {
        if (nextPage > 1) next.set('page', String(nextPage));
        else next.delete('page');
      }),
    [update],
  );

  const clear = useCallback(
    () => update((next) => [...next.keys()].forEach((key) => next.delete(key))),
    [update],
  );

  return { filters, page, hasFilters, setFilter, setPage, clear };
}
