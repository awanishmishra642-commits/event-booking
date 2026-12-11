import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { Page, TicketEvent } from '../../lib/types';
import type { EventPayload } from './event-form.schema';

export const ADMIN_PAGE_SIZE = 50;

export function useAdminEvents(page: number) {
  return useQuery({
    queryKey: ['events', 'admin', page],
    queryFn: ({ signal }) =>
      api.get<Page<TicketEvent>>('/api/events', {
        query: { page, pageSize: ADMIN_PAGE_SIZE },
        signal,
      }),
    placeholderData: keepPreviousData,
  });
}

/** Any change to an event affects the dashboard and bookings too. */
function useInvalidateEvents() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ['events'] });
}

export function useCreateEvent() {
  const invalidate = useInvalidateEvents();
  return useMutation({
    mutationFn: (payload: EventPayload) => api.post<TicketEvent>('/api/events', payload),
    onSuccess: invalidate,
  });
}

export function useUpdateEvent(id: string) {
  const invalidate = useInvalidateEvents();
  return useMutation({
    mutationFn: (patch: Partial<EventPayload>) => api.put<TicketEvent>(`/api/events/${id}`, patch),
    onSuccess: invalidate,
  });
}

export function useAddSeats(id: string) {
  const invalidate = useInvalidateEvents();
  return useMutation({
    mutationFn: (seats: number) => api.post<TicketEvent>(`/api/events/${id}/add-seats`, { seats }),
    onSuccess: invalidate,
  });
}

export function useDeleteEvent(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.delete(`/api/events/${id}`),
    // Deleting cancels bookings, so My bookings changes as well.
    onSuccess: () =>
      queryClient.invalidateQueries({
        predicate: (q) => ['events', 'bookings'].includes(String(q.queryKey[0])),
      }),
  });
}
