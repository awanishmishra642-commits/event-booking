import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { Page, SupportRequest, SupportRequestStatus, TicketEvent } from '../../lib/types';
import type { SupportRequestInput } from './support.schema';

const supportKey = ['support'] as const;

export function useMySupportRequests() {
  return useQuery({
    queryKey: [...supportKey, 'mine'],
    queryFn: ({ signal }) =>
      api
        .get<{ data: SupportRequest[] }>('/api/support/requests/mine', { signal })
        .then((r) => r.data),
  });
}

export function useSupportInbox(status: SupportRequestStatus) {
  return useQuery({
    queryKey: [...supportKey, 'inbox', status],
    queryFn: ({ signal }) =>
      api
        .get<{ data: SupportRequest[] }>('/api/support/requests', { query: { status }, signal })
        .then((r) => r.data),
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

export function useCreateSupportRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SupportRequestInput) =>
      api.post<SupportRequest>('/api/support/requests', input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: supportKey }),
  });
}

export function useResolveSupportRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, response }: { id: string; response: string }) =>
      api.patch<SupportRequest>(`/api/support/requests/${id}`, { status: 'RESOLVED', response }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: supportKey }),
  });
}
