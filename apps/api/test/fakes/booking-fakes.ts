import type { Window } from '../../src/shared/paging.js';
import { randomUUID } from 'node:crypto';
import type {
  BookingRepository,
  BookOutcome,
  BookRequest,
  CancelOutcome,
} from '../../src/modules/bookings/booking.repository.js';
import type { BookingRecord, BookingWithEvent } from '../../src/modules/bookings/booking.types.js';
import { InMemoryStore, type StoredBooking } from './in-memory-store.js';

/**
 * In-memory BookingRepository for unit tests. Each method runs without awaiting
 * anything, so in single-threaded JS it is naturally atomic, like a DB transaction.
 */
export class InMemoryBookingRepository implements BookingRepository {
  constructor(private readonly store = new InMemoryStore()) {}

  async book({
    userId,
    eventId,
    tickets,
    now,
    idempotencyKey,
    maxTicketsPerUser,
    bookedById,
    forSupportRequestId,
  }: BookRequest): Promise<BookOutcome> {
    const supportRequest =
      forSupportRequestId === undefined
        ? undefined
        : this.store.supportRequests.find((r) => r.id === forSupportRequestId);
    if (forSupportRequestId !== undefined && !supportRequest) {
      throw new Error(`Support request ${forSupportRequestId} not found`);
    }
    if (supportRequest?.bookingId) return { ok: false, reason: 'SUPPORT_REQUEST_BOOKED' };

    if (idempotencyKey !== undefined) {
      const existing = this.store.bookings.find(
        (b) => b.userId === userId && b.idempotencyKey === idempotencyKey,
      );
      if (existing) {
        return existing.eventId === eventId && existing.tickets === tickets
          ? { ok: true, replayed: true, booking: strip(existing) }
          : { ok: false, reason: 'IDEMPOTENCY_KEY_REUSED' };
      }
    }

    const event = this.store.events.find((e) => e.id === eventId && e.deletedAt === null);
    if (!event) return { ok: false, reason: 'EVENT_NOT_FOUND' };
    if (event.startsAt <= now) return { ok: false, reason: 'EVENT_STARTED' };
    if (maxTicketsPerUser !== undefined) {
      const held = this.store.bookings
        .filter((b) => b.userId === userId && b.eventId === eventId && b.status === 'CONFIRMED')
        .reduce((sum, b) => sum + b.tickets, 0);
      if (held + tickets > maxTicketsPerUser) {
        return { ok: false, reason: 'TICKET_LIMIT', limit: maxTicketsPerUser, held };
      }
    }
    if (event.seatsAvailable < tickets) {
      return { ok: false, reason: 'INSUFFICIENT_SEATS', available: event.seatsAvailable };
    }

    event.seatsAvailable -= tickets;
    const booking: StoredBooking = {
      id: randomUUID(),
      userId,
      eventId,
      tickets,
      unitPriceMinor: event.priceMinor,
      totalPriceMinor: event.priceMinor * tickets,
      status: 'CONFIRMED',
      bookedAt: now,
      cancelledAt: null,
      idempotencyKey: idempotencyKey ?? null,
      bookedById: bookedById ?? null,
    };
    this.store.bookings.push(booking);
    if (supportRequest) {
      supportRequest.bookingId = booking.id;
      supportRequest.updatedAt = now;
    }
    return { ok: true, replayed: false, booking: strip(booking) };
  }

  async findById(id: string): Promise<BookingRecord | null> {
    const booking = this.store.bookings.find((b) => b.id === id);
    return booking ? strip(booking) : null;
  }

  async countForUser(userId: string): Promise<number> {
    return this.store.bookings.filter((b) => b.userId === userId).length;
  }

  async listForUser(userId: string, window?: Window): Promise<BookingWithEvent[]> {
    const skip = window?.skip ?? 0;
    return this.store.bookings
      .filter((b) => b.userId === userId)
      .sort((a, b) => b.bookedAt.getTime() - a.bookedAt.getTime() || b.id.localeCompare(a.id))
      .slice(skip, window ? skip + window.take : undefined)
      .map((booking) => {
        const { id, code, name, venue, category, startsAt, timezone } = this.store.events.find(
          (e) => e.id === booking.eventId,
        )!;
        return {
          ...strip(booking),
          event: { id, code, name, venue, category, startsAt, timezone },
        };
      });
  }

  async cancel(id: string, now: Date): Promise<CancelOutcome> {
    const booking = this.store.bookings.find((b) => b.id === id);
    if (!booking) return { ok: false, reason: 'NOT_FOUND' };
    if (booking.status === 'CANCELLED') return { ok: false, reason: 'ALREADY_CANCELLED' };
    const event = this.store.events.find((e) => e.id === booking.eventId)!;
    if (event.startsAt <= now) return { ok: false, reason: 'EVENT_STARTED' };

    booking.status = 'CANCELLED';
    booking.cancelledAt = now;
    event.seatsAvailable += booking.tickets;
    return { ok: true, booking: strip(booking) };
  }
}

function strip({ idempotencyKey: _key, ...booking }: StoredBooking): BookingRecord {
  return { ...booking };
}
