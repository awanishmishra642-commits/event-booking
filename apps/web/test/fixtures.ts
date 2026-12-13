import { http, HttpResponse } from 'msw';
import type { Booking, MyBooking, Page, TicketEvent, User } from '../src/lib/types';

export const alice: User = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Alice Rao',
  email: 'alice@example.com',
  role: 'USER',
  emailVerified: true,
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

let seq = 0;
/** A future event with sensible defaults; override what the test cares about. */
export function anEvent(overrides: Partial<TicketEvent> = {}): TicketEvent {
  seq += 1;
  return {
    id: `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`,
    code: `EVT-${seq}`,
    name: `Event ${seq}`,
    venue: 'Town Hall',
    category: 'CONCERT',
    startsAt: '2030-03-15T19:30:00.000Z',
    price: 25,
    seatsAvailable: 100,
    // Same zone as the test browser (TZ=UTC), so times read the same; tests about
    // time zones set it explicitly.
    timezone: 'UTC',
    createdAt: '2030-01-01T00:00:00.000Z',
    updatedAt: '2030-01-01T00:00:00.000Z',
    ...overrides,
  };
}

/**
 * Serves GET /api/events/search with `events` and records every query it receives,
 * so tests can assert on the filters the dashboard sent.
 */
export function eventSearch(events: TicketEvent[], meta: Partial<Page<TicketEvent>['meta']> = {}) {
  const queries: URLSearchParams[] = [];
  const handler = http.get('/api/events/search', ({ request }) => {
    queries.push(new URL(request.url).searchParams);
    return HttpResponse.json({
      data: events,
      meta: {
        page: 1,
        pageSize: 12,
        total: events.length,
        totalPages: events.length ? 1 : 0,
        ...meta,
      },
    });
  });
  return { handler, queries, last: () => queries.at(-1) };
}

/** A booking as returned by POST /api/events/:id/book. */
export function aBooking(overrides: Partial<Booking> = {}): Booking {
  seq += 1;
  return {
    id: `b0000000-0000-4000-8000-${String(seq).padStart(12, '0')}`,
    eventId: '00000000-0000-4000-8000-000000000001',
    tickets: 1,
    unitPrice: 25,
    totalPrice: 25,
    status: 'CONFIRMED',
    bookedAt: '2030-01-02T10:00:00.000Z',
    cancelledAt: null,
    ...overrides,
  };
}

/** A row of GET /api/bookings/me. */
export function aMyBooking(event: TicketEvent, overrides: Partial<MyBooking> = {}): MyBooking {
  const { id, code, name, venue, category, startsAt, timezone } = event;
  return {
    ...aBooking({ eventId: id }),
    event: { id, code, name, venue, category, startsAt, timezone },
    canCancel: true,
    ...overrides,
  };
}

/** One page holding every row, as a paged list endpoint answers. */
export const onePage = <T>(data: T[]) => ({
  data,
  meta: { page: 1, pageSize: 20, total: data.length, totalPages: data.length ? 1 : 0 },
});
