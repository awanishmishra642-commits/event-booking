import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { Booking, MyBooking } from '../../lib/types';

export const myBookingsKey = ['bookings', 'me'] as const;

export function useMyBookings() {
  return useQuery({
    queryKey: myBookingsKey,
    queryFn: ({ signal }) =>
      api.get<{ data: MyBooking[] }>('/api/bookings/me', { signal }).then((r) => r.data),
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
