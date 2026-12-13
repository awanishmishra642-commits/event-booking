import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { User } from '../../lib/types';
import type { RegisterValues } from '../auth/auth.schemas';

const staffKey = ['admin', 'staff'] as const;

/** Admins and support agents. */
export function useStaff() {
  return useQuery({
    queryKey: staffKey,
    queryFn: ({ signal }) =>
      api.get<{ data: User[] }>('/api/admin/staff', { signal }).then((r) => r.data),
  });
}

/** The agent becomes a customer and is logged out everywhere. */
export function useRemoveSupportAgent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/admin/staff/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: staffKey }),
  });
}

export function useCreateSupportAgent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: RegisterValues) => api.post<User>('/api/admin/staff', values),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: staffKey }),
  });
}
