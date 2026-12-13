import type { Window } from '../../shared/paging.js';
import type { BookingRecord, BookingWithEvent } from './booking.types.js';

export interface BookRequest {
  userId: string;
  eventId: string;
  tickets: number;
  /** Decides "has the event started?" and becomes bookedAt. */
  now: Date;
  idempotencyKey?: string;
  /** Most confirmed tickets one user may hold for the event, counting this booking. None: no limit. */
  maxTicketsPerUser?: number;
  /** Staff member booking on the user's behalf. */
  bookedById?: string;
  /**
   * The support request this booking fulfils. The booking is linked to it in the same
   * transaction, and only if it has no booking yet, so a request is never booked twice.
   */
  forSupportRequestId?: string;
}

export type BookOutcome =
  | { ok: true; booking: BookingRecord; replayed: boolean }
  | {
      ok: false;
      reason:
        'EVENT_NOT_FOUND' | 'EVENT_STARTED' | 'IDEMPOTENCY_KEY_REUSED' | 'SUPPORT_REQUEST_BOOKED';
    }
  | { ok: false; reason: 'INSUFFICIENT_SEATS'; available: number }
  | { ok: false; reason: 'TICKET_LIMIT'; limit: number; held: number };

export type CancelOutcome =
  | { ok: true; booking: BookingRecord }
  | { ok: false; reason: 'NOT_FOUND' | 'ALREADY_CANCELLED' | 'EVENT_STARTED' };

/**
 * Persistence port for bookings. `book` and `cancel` are atomic: seat counts can never go
 * negative or be returned twice, however many requests race. Business outcomes are returned
 * as values (not thrown) so the service decides how to present them.
 * Behaviour is pinned down by test/contracts/booking-repository.contract.ts.
 */
export interface BookingRepository {
  book(request: BookRequest): Promise<BookOutcome>;
  findById(id: string): Promise<BookingRecord | null>;
  /** Newest first, including bookings for events that were deleted since. */
  /** Newest first; all of them unless a window is given. */
  listForUser(userId: string, window?: Window): Promise<BookingWithEvent[]>;
  countForUser(userId: string): Promise<number>;
  cancel(id: string, now: Date): Promise<CancelOutcome>;
}
