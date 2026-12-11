import { http, HttpResponse } from 'msw';
import type { User } from '../src/lib/types';

export const alice: User = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Alice Rao',
  email: 'alice@example.com',
  role: 'USER',
  createdAt: '2030-01-01T00:00:00.000Z',
};

export const admin: User = {
  ...alice,
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Ada Admin',
  email: 'admin@example.com',
  role: 'ADMIN',
};

/** GET /api/auth/me answering as `user` (session restore). */
export const meAs = (user: User) => http.get('/api/auth/me', () => HttpResponse.json({ user }));

/** An API error response in the server's standard shape. */
export function apiError(status: number, code: string, message: string, details?: unknown) {
  return HttpResponse.json(
    { error: { code, message, ...(details ? { details } : {}) }, requestId: 'req-test' },
    { status },
  );
}

/** An empty events page, so the dashboard can render in tests that are not about events. */
export const noEvents = http.get('/api/events/search', () =>
  HttpResponse.json({ data: [], meta: { page: 1, pageSize: 12, total: 0, totalPages: 0 } }),
);
