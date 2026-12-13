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

export function useCreateSupportAgent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: RegisterValues) => api.post<User>('/api/admin/staff', values),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: staffKey }),
  });
}
