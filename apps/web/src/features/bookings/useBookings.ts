import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { Booking, MyBooking, Page } from '../../lib/types';

export const myBookingsKey = ['bookings', 'me'] as const;

export function useMyBookings(page: number) {
  return useQuery({
    queryKey: [...myBookingsKey, page],
    queryFn: ({ signal }) =>
      api.get<Page<MyBooking>>('/api/bookings/me', { query: { page }, signal }),
    placeholderData: keepPreviousData,
  });
}

/** Seat counts and the user's bookings change together, so refresh both. */
function useRefreshAfterBooking() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['events'] }),
      queryClient.invalidateQueries({ queryKey: ['bookings'] }),
    ]);
}

export function useBookTickets(eventId: string) {
  const refresh = useRefreshAfterBooking();
  return useMutation({
    mutationFn: ({ tickets, idempotencyKey }: { tickets: number; idempotencyKey: string }) =>
      api.post<Booking>(
        `/api/events/${eventId}/book`,
        { tickets },
        { headers: { 'Idempotency-Key': idempotencyKey } },
      ),
    // Success or a conflict both mean availability changed: show the real numbers.
    onSettled: refresh,
  });
}

export function useCancelBooking() {
  const refresh = useRefreshAfterBooking();
  return useMutation({
    mutationFn: (bookingId: string) => api.post<Booking>(`/api/bookings/${bookingId}/cancel`),
    onSettled: refresh,
  });
}
