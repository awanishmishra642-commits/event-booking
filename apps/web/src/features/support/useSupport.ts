import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { Page, SupportRequest, SupportRequestStatus, TicketEvent } from '../../lib/types';
import type { SupportRequestInput } from './support.schema';

const supportKey = ['support'] as const;

/** Conversations change on the other side too: look for new messages every 15 seconds. */
export const SUPPORT_REFRESH_MS = 15_000;

export function useMySupportRequests(page: number) {
  return useQuery({
    queryKey: [...supportKey, 'mine', page],
    queryFn: ({ signal }) =>
      api.get<Page<SupportRequest>>('/api/support/requests/mine', { query: { page }, signal }),
    placeholderData: keepPreviousData,
    refetchInterval: SUPPORT_REFRESH_MS,
  });
}

export function useSupportInbox(status: SupportRequestStatus, page: number) {
  return useQuery({
    queryKey: [...supportKey, 'inbox', status, page],
    queryFn: ({ signal }) =>
      api.get<Page<SupportRequest>>('/api/support/requests', {
        query: { status, page },
        signal,
      }),
    placeholderData: keepPreviousData,
    refetchInterval: SUPPORT_REFRESH_MS,
  });
}

/** Upcoming events to pick from for a group booking (the API's largest page). */
export function useEventChoices() {
  return useQuery({
    queryKey: ['events', 'choices'],
    queryFn: ({ signal }) =>
      api
        .get<Page<TicketEvent>>('/api/events/search', { query: { pageSize: 100 }, signal })
        .then((r) => r.data),
  });
}

/** Every support change returns the whole request; refresh the lists that show it. */
function useSupportMutation<T>(send: (input: T) => Promise<SupportRequest>, alsoBookings = false) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: supportKey }),
        alsoBookings && queryClient.invalidateQueries({ queryKey: ['bookings'] }),
        alsoBookings && queryClient.invalidateQueries({ queryKey: ['events'] }),
      ]),
  });
}

export const useCreateSupportRequest = () =>
  useSupportMutation((input: SupportRequestInput) =>
    api.post<SupportRequest>('/api/support/requests', input),
  );

export const useSendSupportMessage = () =>
  useSupportMutation(({ id, body }: { id: string; body: string }) =>
    api.post<SupportRequest>(`/api/support/requests/${id}/messages`, { body }),
  );

export const useResolveSupportRequest = () =>
  useSupportMutation((id: string) =>
    api.post<SupportRequest>(`/api/support/requests/${id}/resolve`),
  );

/** The customer's answer to "Did this solve your problem?". */
export const useSupportFeedback = () =>
  useSupportMutation(
    ({ id, resolved, message }: { id: string; resolved: boolean; message?: string }) =>
      api.post<SupportRequest>(`/api/support/requests/${id}/feedback`, {
        resolved,
        ...(message && { message }),
      }),
  );

/** Staff book a group request: the tickets and account agreed with the customer. */
export const useBookSupportRequest = () =>
  useSupportMutation(
    ({ id, tickets, email }: { id: string; tickets: number; email: string }) =>
      api.post<SupportRequest>(`/api/support/requests/${id}/book`, { tickets, email }),
    true,
  );
