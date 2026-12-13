import { beforeEach, describe, expect, it } from 'vitest';
import { BookingService } from '../../src/modules/bookings/booking.service.js';
import type { EventRecord } from '../../src/modules/events/event.types.js';
import { anEvent } from '../contracts/event-repository.contract.js';
import { InMemoryBookingRepository } from '../fakes/booking-fakes.js';
import { InMemoryEventRepository } from '../fakes/event-fakes.js';
import { InMemoryStore } from '../fakes/in-memory-store.js';
import { FixedClock } from '../helpers/fixed-clock.js';

const NOW = new Date('2030-01-01T12:00:00Z');
const ALICE = 'user-alice';
const BOB = 'user-bob';
const MISSING_ID = '00000000-0000-0000-0000-000000000000';

describe('BookingService', () => {
  let events: InMemoryEventRepository;
  let clock: FixedClock;
  let service: BookingService;
  let concert: EventRecord;

  beforeEach(async () => {
    const store = new InMemoryStore();
    events = new InMemoryEventRepository(store);
    clock = new FixedClock(NOW);
    service = new BookingService(new InMemoryBookingRepository(store), clock);
    concert = await events.create(
      anEvent({ priceMinor: 49950, seatsAvailable: 5, startsAt: new Date('2030-01-02T12:00:00Z') }),
    );
  });

  describe('book', () => {
    it('returns the booking with prices in major units', async () => {
      const result = await service.book(ALICE, concert.id, { tickets: 2 });

      expect(result).toEqual({
        replayed: false,
        booking: {
          id: expect.any(String),
          eventId: concert.id,
          tickets: 2,
          unitPrice: 499.5,
          totalPrice: 999,
          status: 'CONFIRMED',
          bookedAt: NOW,
          cancelledAt: null,
        },
      });
    });

    it('explains how many seats are left when asking for too many (BR-2)', async () => {
      await expect(service.book(ALICE, concert.id, { tickets: 6 })).rejects.toMatchObject({
        code: 'INSUFFICIENT_SEATS',
        status: 409,
        message: 'Only 5 seats left',
        details: { available: 5, requested: 6 },
      });
    });

    it('limits each person to 10 tickets per event and points to support for more', async () => {
      const big = await events.create(anEvent({ code: 'BIG', seatsAvailable: 500 }));

      await expect(service.book(ALICE, big.id, { tickets: 11 })).rejects.toMatchObject({
        code: 'TICKET_LIMIT_REACHED',
        status: 409,
        message:
          'You can book up to 10 tickets per event. For more, ask our support team for a bulk booking.',
        details: { limit: 10, held: 0, requested: 11, remaining: 10 },
      });

      await service.book(ALICE, big.id, { tickets: 7 });
      await expect(service.book(ALICE, big.id, { tickets: 4 })).rejects.toMatchObject({
        code: 'TICKET_LIMIT_REACHED',
        message:
          'You already have 7 tickets for this event, so you can book 3 more. For more, ask our support team for a bulk booking.',
        details: { limit: 10, held: 7, requested: 4, remaining: 3 },
      });
    });

    it('says "sold out" when no seats are left', async () => {
      await service.book(ALICE, concert.id, { tickets: 5 });

      await expect(service.book(BOB, concert.id, { tickets: 1 })).rejects.toMatchObject({
        code: 'INSUFFICIENT_SEATS',
        message: 'This event is sold out',
      });
    });

    it('refuses an event that has started (BR-3)', async () => {
      clock.advanceBy({ hours: 24 });

      await expect(service.book(ALICE, concert.id, { tickets: 1 })).rejects.toMatchObject({
        code: 'EVENT_ALREADY_STARTED',
        status: 409,
        message: 'This event has already started',
      });
    });

    it('responds NOT_FOUND for an unknown event', async () => {
      await expect(service.book(ALICE, MISSING_ID, { tickets: 1 })).rejects.toMatchObject({
        code: 'NOT_FOUND',
        message: 'Event not found',
      });
    });

    it('replays a request with the same idempotency key', async () => {
      const first = await service.book(ALICE, concert.id, { tickets: 1 }, 'key-1');

      const second = await service.book(ALICE, concert.id, { tickets: 1 }, 'key-1');

      expect(second).toEqual({ replayed: true, booking: first.booking });
    });

    it('rejects an idempotency key reused for a different booking with 422', async () => {
      await service.book(ALICE, concert.id, { tickets: 1 }, 'key-1');

      await expect(service.book(ALICE, concert.id, { tickets: 2 }, 'key-1')).rejects.toMatchObject({
        code: 'IDEMPOTENCY_KEY_REUSED',
        status: 422,
      });
    });
  });

  describe('listMine', () => {
    it('shows each booking with its event and whether it can still be cancelled', async () => {
      const kept = await service.book(ALICE, concert.id, { tickets: 1 });
      clock.advanceBy({ minutes: 1 });
      const dropped = await service.book(ALICE, concert.id, { tickets: 1 });
      await service.cancel(ALICE, dropped.booking.id);

      const list = await service.listMine(ALICE);

      expect(list.map((b) => [b.id, b.status, b.canCancel])).toEqual([
        [dropped.booking.id, 'CANCELLED', false],
        [kept.booking.id, 'CONFIRMED', true],
      ]);
      expect(list[1]?.event).toMatchObject({ code: concert.code, name: concert.name });
      expect(list[1]).not.toHaveProperty('unitPriceMinor');
    });

    it('marks confirmed bookings as not cancellable once the event has started', async () => {
      await service.book(ALICE, concert.id, { tickets: 1 });
      clock.advanceBy({ hours: 24 });

      const [booking] = await service.listMine(ALICE);

      expect(booking).toMatchObject({ status: 'CONFIRMED', canCancel: false });
    });
  });

  describe('cancel (BR-5)', () => {
    it('cancels your own booking before the event starts', async () => {
      const { booking } = await service.book(ALICE, concert.id, { tickets: 2 });

      const cancelled = await service.cancel(ALICE, booking.id);

      expect(cancelled).toMatchObject({ id: booking.id, status: 'CANCELLED', cancelledAt: NOW });
      expect((await events.findById(concert.id))?.seatsAvailable).toBe(5);
    });

    it("treats someone else's booking as not found, so ids reveal nothing", async () => {
      const { booking } = await service.book(ALICE, concert.id, { tickets: 1 });

      await expect(service.cancel(BOB, booking.id)).rejects.toMatchObject({
        code: 'NOT_FOUND',
        status: 404,
        message: 'Booking not found',
      });
      expect((await events.findById(concert.id))?.seatsAvailable).toBe(4);
    });

    it('refuses to cancel twice', async () => {
      const { booking } = await service.book(ALICE, concert.id, { tickets: 1 });
      await service.cancel(ALICE, booking.id);

      await expect(service.cancel(ALICE, booking.id)).rejects.toMatchObject({
        code: 'BOOKING_ALREADY_CANCELLED',
        status: 409,
      });
    });

    it('refuses once the event has started', async () => {
      const { booking } = await service.book(ALICE, concert.id, { tickets: 1 });
      clock.advanceBy({ hours: 24 });

      await expect(service.cancel(ALICE, booking.id)).rejects.toMatchObject({
        code: 'EVENT_ALREADY_STARTED',
        message: 'Bookings cannot be cancelled after the event has started',
      });
    });

    it('responds NOT_FOUND for an unknown booking', async () => {
      await expect(service.cancel(ALICE, MISSING_ID)).rejects.toMatchObject({
        code: 'NOT_FOUND',
        message: 'Booking not found',
      });
    });
  });
});
