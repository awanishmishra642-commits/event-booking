import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { Page, TicketEvent } from '../../lib/types';
import type { EventFilters } from './useEventFilters';

export const PAGE_SIZE = 12;

/** A yyyy-mm-dd date input as an ISO instant at the start or end of that local day. */
function dayBoundary(date: string, edge: 'start' | 'end'): string {
  if (!date) return '';
  const instant = new Date(`${date}T${edge === 'start' ? '00:00:00.000' : '23:59:59.999'}`);
  return Number.isNaN(instant.getTime()) ? date : instant.toISOString();
}

export function useEventSearch(filters: EventFilters, page: number) {
  const query = {
    q: filters.q,
    venue: filters.venue,
    category: filters.category,
    from: dayBoundary(filters.from, 'start'),
    to: dayBoundary(filters.to, 'end'),
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
    page,
    pageSize: PAGE_SIZE,
  };
  return useQuery({
    queryKey: ['events', 'search', query],
    queryFn: ({ signal }) => api.get<Page<TicketEvent>>('/api/events/search', { query, signal }),
    // Keep showing the current results while the next filter's results load: no flashing.
    placeholderData: keepPreviousData,
  });
}
