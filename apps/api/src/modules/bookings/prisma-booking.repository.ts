import type { Window } from '../../shared/paging.js';
import { isUniqueViolation, type Database } from '../../shared/db/prisma.js';
import type {
  BookingRepository,
  BookOutcome,
  BookRequest,
  CancelOutcome,
} from './booking.repository.js';
import type { BookingRecord, BookingWithEvent } from './booking.types.js';

type Tx = Parameters<Parameters<Database['$transaction']>[0]>[0];

const bookingFields = {
  id: true,
  userId: true,
  eventId: true,
  tickets: true,
  unitPriceMinor: true,
  totalPriceMinor: true,
  status: true,
  bookedAt: true,
  cancelledAt: true,
  bookedById: true,
} as const;

const eventSummaryFields = {
  id: true,
  code: true,
  name: true,
  venue: true,
  category: true,
  startsAt: true,
  timezone: true,
} as const;

/** Bookings queue on one event row's lock under load, so allow them time to wait their turn. */
const TX_OPTIONS = { maxWait: 15_000, timeout: 15_000 };

/**
 * PostgreSQL-backed BookingRepository.
 *
 * Concurrency design: every write that touches an event's seats locks that event row first
 * (the guarded UPDATE in `book`, SELECT ... FOR UPDATE in `cancel`, the UPDATE in event
 * soft-delete); a booking for a support request locks that request's row before the event. One consistent lock order means no deadlocks, and the guarded UPDATE
 * (`seats_available >= tickets`) is re-checked by Postgres after any wait, so stock can
 * never be oversold. The CHECK constraint seats_available >= 0 is a last line of defence.
 */
export class PrismaBookingRepository implements BookingRepository {
  constructor(private readonly db: Database) {}

  async book(request: BookRequest): Promise<BookOutcome> {
    try {
      return await this.db.$transaction((tx) => this.bookIn(tx, request), TX_OPTIONS);
    } catch (err) {
      // Two requests with the same new idempotency key raced: the unique index rejected
      // the second insert (rolling back its seat decrement). Replay the winner.
      if (request.idempotencyKey !== undefined && isUniqueViolation(err)) {
        const replayed = await this.replay(this.db, request);
        if (replayed) return replayed;
      }
      throw err;
    }
  }

  private async bookIn(tx: Tx, request: BookRequest): Promise<BookOutcome> {
    const {
      userId,
      eventId,
      tickets,
      now,
      idempotencyKey,
      maxTicketsPerUser,
      bookedById,
      forSupportRequestId,
    } = request;
    if (idempotencyKey !== undefined) {
      const replayed = await this.replay(tx, request);
      if (replayed) return replayed;
    }
    if (forSupportRequestId !== undefined) {
      // Racing bookings for one request queue on its row; each sees whether one won.
      const [row] = await tx.$queryRaw<{ booking_id: string | null }[]>`
        SELECT booking_id FROM support_requests WHERE id = ${forSupportRequestId}::uuid FOR UPDATE`;
      if (!row) throw new Error(`Support request ${forSupportRequestId} not found`);
      if (row.booking_id !== null) return { ok: false, reason: 'SUPPORT_REQUEST_BOOKED' };
    }

    if (maxTicketsPerUser !== undefined) {
      // Lock the event row first (the same order as every other seat write), so this
      // user's concurrent bookings for the event queue here and each sees the others' count.
      await tx.$executeRaw`SELECT 1 FROM events WHERE id = ${eventId}::uuid FOR UPDATE`;
      const { _sum } = await tx.booking.aggregate({
        where: { userId, eventId, status: 'CONFIRMED' },
        _sum: { tickets: true },
      });
      const held = _sum.tickets ?? 0;
      if (held + tickets > maxTicketsPerUser) {
        return { ok: false, reason: 'TICKET_LIMIT', limit: maxTicketsPerUser, held };
      }
    }

    const { count } = await tx.event.updateMany({
      where: {
        id: eventId,
        deletedAt: null,
        startsAt: { gt: now },
        seatsAvailable: { gte: tickets },
      },
      data: { seatsAvailable: { decrement: tickets } },
    });
    if (count === 0) return this.whyNotBookable(tx, eventId, now);

    // The row is locked by our UPDATE, so this price is the one we sold at.
    const { priceMinor } = await tx.event.findUniqueOrThrow({
      where: { id: eventId },
      select: { priceMinor: true },
    });
    const booking = await tx.booking.create({
      data: {
        userId,
        eventId,
        tickets,
        unitPriceMinor: priceMinor,
        totalPriceMinor: priceMinor * tickets,
        idempotencyKey: idempotencyKey ?? null,
        bookedAt: now,
        bookedById: bookedById ?? null,
      },
      select: bookingFields,
    });
    if (forSupportRequestId !== undefined) {
      await tx.supportRequest.update({
        where: { id: forSupportRequestId },
        data: { bookingId: booking.id, updatedAt: now },
      });
    }
    return { ok: true, replayed: false, booking };
  }

  /** The original booking for this user+key, a reuse error, or null if the key is new. */
  private async replay(
    db: Tx | Database,
    { userId, eventId, tickets, idempotencyKey }: BookRequest,
  ): Promise<BookOutcome | null> {
    const existing = await db.booking.findUnique({
      where: { userId_idempotencyKey: { userId, idempotencyKey: idempotencyKey! } },
      select: bookingFields,
    });
    if (!existing) return null;
    return existing.eventId === eventId && existing.tickets === tickets
      ? { ok: true, replayed: true, booking: existing }
      : { ok: false, reason: 'IDEMPOTENCY_KEY_REUSED' };
  }

  private async whyNotBookable(tx: Tx, eventId: string, now: Date): Promise<BookOutcome> {
    const event = await tx.event.findFirst({
      where: { id: eventId, deletedAt: null },
      select: { startsAt: true, seatsAvailable: true },
    });
    if (!event) return { ok: false, reason: 'EVENT_NOT_FOUND' };
    if (event.startsAt <= now) return { ok: false, reason: 'EVENT_STARTED' };
    return { ok: false, reason: 'INSUFFICIENT_SEATS', available: event.seatsAvailable };
  }

  findById(id: string): Promise<BookingRecord | null> {
    return this.db.booking.findUnique({ where: { id }, select: bookingFields });
  }

  listForUser(userId: string, window?: Window): Promise<BookingWithEvent[]> {
    return this.db.booking.findMany({
      where: { userId },
      orderBy: [{ bookedAt: 'desc' }, { id: 'desc' }],
      select: { ...bookingFields, event: { select: eventSummaryFields } },
      ...window,
    });
  }

  countForUser(userId: string): Promise<number> {
    return this.db.booking.count({ where: { userId } });
  }

  cancel(id: string, now: Date): Promise<CancelOutcome> {
    return this.db.$transaction(async (tx): Promise<CancelOutcome> => {
      const found = await tx.booking.findUnique({ where: { id }, select: { eventId: true } });
      if (!found) return { ok: false, reason: 'NOT_FOUND' };

      // Lock the event row first (same order as book and delete), then re-read the booking.
      await tx.$executeRaw`SELECT 1 FROM events WHERE id = ${found.eventId}::uuid FOR UPDATE`;
      const booking = await tx.booking.findUniqueOrThrow({
        where: { id },
        select: { ...bookingFields, event: { select: { startsAt: true } } },
      });
      if (booking.status === 'CANCELLED') return { ok: false, reason: 'ALREADY_CANCELLED' };
      if (booking.event.startsAt <= now) return { ok: false, reason: 'EVENT_STARTED' };

      const cancelled = await tx.booking.update({
        where: { id },
        data: { status: 'CANCELLED', cancelledAt: now },
        select: bookingFields,
      });
      await tx.event.update({
        where: { id: booking.eventId },
        data: { seatsAvailable: { increment: booking.tickets } },
      });
      return { ok: true, booking: cancelled };
    }, TX_OPTIONS);
  }
}
