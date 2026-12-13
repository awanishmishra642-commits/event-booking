import { pageOf, windowOf, type Page, type PagingQuery } from '../../shared/paging.js';
import { noNotifications, type Notifications } from '../account/notifications.js';
import type { Clock } from '../../shared/clock.js';
import { AppError } from '../../shared/errors/app-error.js';
import { fromMinor } from '../../shared/money.js';
import type { BookingRepository, BookOutcome, CancelOutcome } from './booking.repository.js';
import type { BookTicketsInput } from './booking.schemas.js';
import type { BookingEventSummary, BookingRecord, BookingWithEvent } from './booking.types.js';

/** A booking as the API returns it: prices in major units, no user id. */
export interface BookingView {
  id: string;
  eventId: string;
  tickets: number;
  unitPrice: number;
  totalPrice: number;
  status: BookingRecord['status'];
  bookedAt: Date;
  cancelledAt: Date | null;
}

/** Self-service limit per person per event; support staff can book more (bulk bookings). */
export const MAX_TICKETS_PER_PERSON = 10;

/** A row on "My Bookings": the booking, its event, and whether Cancel should be offered. */
export interface MyBookingView extends BookingView {
  event: BookingEventSummary;
  canCancel: boolean;
}

function toBookingView(b: BookingRecord): BookingView {
  return {
    id: b.id,
    eventId: b.eventId,
    tickets: b.tickets,
    unitPrice: fromMinor(b.unitPriceMinor),
    totalPrice: fromMinor(b.totalPriceMinor),
    status: b.status,
    bookedAt: b.bookedAt,
    cancelledAt: b.cancelledAt,
  };
}

/** Turns a failed booking into the API error the client sees. */
function bookingError(outcome: Exclude<BookOutcome, { ok: true }>, requested: number): AppError {
  switch (outcome.reason) {
    case 'EVENT_NOT_FOUND':
      return new AppError('NOT_FOUND', 'Event not found');
    case 'EVENT_STARTED':
      return new AppError('EVENT_ALREADY_STARTED', 'This event has already started');
    case 'IDEMPOTENCY_KEY_REUSED':
      return new AppError(
        'IDEMPOTENCY_KEY_REUSED',
        'This Idempotency-Key was already used for a different booking',
      );
    case 'INSUFFICIENT_SEATS':
      return new AppError(
        'INSUFFICIENT_SEATS',
        outcome.available === 0
          ? 'This event is sold out'
          : `Only ${outcome.available} seat${outcome.available === 1 ? '' : 's'} left`,
        { available: outcome.available, requested },
      );
    case 'SUPPORT_REQUEST_BOOKED':
      return new AppError('SUPPORT_REQUEST_STATE', 'Tickets were already booked for this request');
    case 'TICKET_LIMIT': {
      const { limit, held } = outcome;
      const remaining = Math.max(0, limit - held);
      const bulk = 'For more, ask our support team for a bulk booking.';
      return new AppError(
        'TICKET_LIMIT_REACHED',
        held === 0
          ? `You can book up to ${limit} tickets per event. ${bulk}`
          : `You already have ${held} tickets for this event, so you can book ${remaining} more. ${bulk}`,
        { limit, held, requested, remaining },
      );
    }
  }
}

function cancelError(outcome: Exclude<CancelOutcome, { ok: true }>): AppError {
  switch (outcome.reason) {
    case 'NOT_FOUND':
      return new AppError('NOT_FOUND', 'Booking not found');
    case 'ALREADY_CANCELLED':
      return new AppError('BOOKING_ALREADY_CANCELLED', 'Booking is already cancelled');
    case 'EVENT_STARTED':
      return new AppError(
        'EVENT_ALREADY_STARTED',
        'Bookings cannot be cancelled after the event has started',
      );
  }
}

/** Booking rules (BR-2 to BR-5). Atomicity lives in the repository; meaning lives here. */
export class BookingService {
  constructor(
    private readonly bookings: BookingRepository,
    private readonly clock: Clock,
    private readonly notifications: Notifications = noNotifications,
  ) {}

  async book(
    userId: string,
    eventId: string,
    { tickets }: BookTicketsInput,
    idempotencyKey?: string,
  ): Promise<{ booking: BookingView; replayed: boolean }> {
    const outcome = await this.bookings.book({
      userId,
      eventId,
      tickets,
      now: this.clock.now(),
      idempotencyKey,
      maxTicketsPerUser: MAX_TICKETS_PER_PERSON,
    });
    if (!outcome.ok) throw bookingError(outcome, tickets);
    if (!outcome.replayed) this.notifications.bookingConfirmed({ userId, eventId, tickets });
    return { booking: toBookingView(outcome.booking), replayed: outcome.replayed };
  }

  /**
   * Support staff booking for a customer (bulk bookings): no per-person limit, and the
   * booking records who made it. Seats and "event started" rules still apply.
   */
  async bookForCustomer(
    staffId: string,
    customerId: string,
    eventId: string,
    tickets: number,
    forSupportRequestId?: string,
  ): Promise<BookingView> {
    const outcome = await this.bookings.book({
      userId: customerId,
      eventId,
      tickets,
      now: this.clock.now(),
      bookedById: staffId,
      forSupportRequestId,
    });
    if (!outcome.ok) throw bookingError(outcome, tickets);
    this.notifications.bookingConfirmed({ userId: customerId, eventId, tickets });
    return toBookingView(outcome.booking);
  }

  async listMine(userId: string, paging?: PagingQuery): Promise<MyBookingView[]> {
    const now = this.clock.now();
    const rows = await this.bookings.listForUser(userId, paging && windowOf(paging));
    return rows.map((b: BookingWithEvent) => ({
      ...toBookingView(b),
      event: b.event,
      canCancel: b.status === 'CONFIRMED' && b.event.startsAt > now,
    }));
  }

  async pageMine(userId: string, paging: PagingQuery): Promise<Page<MyBookingView>> {
    const [rows, total] = await Promise.all([
      this.listMine(userId, paging),
      this.bookings.countForUser(userId),
    ]);
    return pageOf(rows, total, paging);
  }

  async cancel(userId: string, bookingId: string): Promise<BookingView> {
    const booking = await this.bookings.findById(bookingId);
    // Someone else's booking looks the same as a missing one: ids reveal nothing.
    if (!booking || booking.userId !== userId) {
      throw new AppError('NOT_FOUND', 'Booking not found');
    }

    const outcome = await this.bookings.cancel(bookingId, this.clock.now());
    if (!outcome.ok) throw cancelError(outcome);
    return toBookingView(outcome.booking);
  }
}
