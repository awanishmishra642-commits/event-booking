import { beforeEach, describe, expect, it } from 'vitest';
import type {
  BookingRepository,
  BookOutcome,
} from '../../src/modules/bookings/booking.repository.js';
import type { EventRepository } from '../../src/modules/events/event.repository.js';
import { anEvent, NOW } from './event-repository.contract.js';

export interface BookingRepos {
  events: EventRepository;
  bookings: BookingRepository;
  /** Creates a user (real rows are needed for foreign keys) and returns its id. */
  createUser: () => Promise<string>;
  /** Creates an open group-booking request by the user for the event; returns its id. */
  createSupportRequest: (userId: string, eventId: string) => Promise<string>;
  /** The booking linked to a support request, if any. */
  supportRequestBookingId: (id: string) => Promise<string | null>;
}

const minutesAfter = (date: Date, minutes: number) => new Date(date.getTime() + minutes * 60_000);

/** Narrows a BookOutcome to success, failing the test with the reason otherwise. */
function booked(outcome: BookOutcome) {
  if (!outcome.ok) throw new Error(`Expected a booking, got ${outcome.reason}`);
  return outcome.booking;
}

/**
 * Behaviour every BookingRepository must have, including atomicity under concurrency.
 * Runs against the in-memory fake (unit) and PostgreSQL (integration).
 */
export function bookingRepositoryContract(name: string, makeRepos: () => Promise<BookingRepos>) {
  describe(`${name} (BookingRepository contract)`, () => {
    let events: EventRepository;
    let bookings: BookingRepository;
    let createUser: () => Promise<string>;
    let createSupportRequest: BookingRepos['createSupportRequest'];
    let supportRequestBookingId: BookingRepos['supportRequestBookingId'];
    let alice: string;

    beforeEach(async () => {
      ({ events, bookings, createUser, createSupportRequest, supportRequestBookingId } =
        await makeRepos());
      alice = await createUser();
    });

    const seatsLeft = async (eventId: string) => (await events.findById(eventId))?.seatsAvailable;

    describe('book', () => {
      it('takes the seats and stores the booking with a price snapshot (BR-4)', async () => {
        const event = await events.create(anEvent({ priceMinor: 49950, seatsAvailable: 10 }));

        const outcome = await bookings.book({
          userId: alice,
          eventId: event.id,
          tickets: 3,
          now: NOW,
        });

        expect(outcome).toEqual({
          ok: true,
          replayed: false,
          booking: {
            id: expect.any(String),
            userId: alice,
            eventId: event.id,
            tickets: 3,
            unitPriceMinor: 49950,
            totalPriceMinor: 149850,
            status: 'CONFIRMED',
            bookedAt: NOW,
            cancelledAt: null,
            bookedById: null,
          },
        });
        expect(await seatsLeft(event.id)).toBe(7);
        await expect(bookings.findById(booked(outcome).id)).resolves.toEqual(booked(outcome));
      });

      it('can sell the very last seats', async () => {
        const event = await events.create(anEvent({ seatsAvailable: 2 }));

        expect(
          (await bookings.book({ userId: alice, eventId: event.id, tickets: 2, now: NOW })).ok,
        ).toBe(true);
        expect(await seatsLeft(event.id)).toBe(0);
      });

      it('refuses more tickets than are available and leaves seats unchanged (BR-2)', async () => {
        const event = await events.create(anEvent({ seatsAvailable: 3 }));

        const outcome = await bookings.book({
          userId: alice,
          eventId: event.id,
          tickets: 4,
          now: NOW,
        });

        expect(outcome).toEqual({ ok: false, reason: 'INSUFFICIENT_SEATS', available: 3 });
        expect(await seatsLeft(event.id)).toBe(3);
      });

      it.each([
        ['already started', -1],
        ['starting exactly now', 0],
      ])('refuses an event that is %s (BR-3)', async (_case, offsetMinutes) => {
        const event = await events.create(
          anEvent({ startsAt: minutesAfter(NOW, offsetMinutes), seatsAvailable: 10 }),
        );

        const outcome = await bookings.book({
          userId: alice,
          eventId: event.id,
          tickets: 1,
          now: NOW,
        });

        expect(outcome).toEqual({ ok: false, reason: 'EVENT_STARTED' });
        expect(await seatsLeft(event.id)).toBe(10);
      });

      it('refuses unknown and deleted events', async () => {
        const event = await events.create(anEvent());
        await events.softDelete(event.id, NOW);

        for (const eventId of [event.id, '00000000-0000-0000-0000-000000000000']) {
          await expect(
            bookings.book({ userId: alice, eventId, tickets: 1, now: NOW }),
          ).resolves.toEqual({
            ok: false,
            reason: 'EVENT_NOT_FOUND',
          });
        }
      });

      it('keeps the booked price when the event price changes later (BR-4)', async () => {
        const event = await events.create(anEvent({ priceMinor: 1000 }));
        const booking = booked(
          await bookings.book({ userId: alice, eventId: event.id, tickets: 2, now: NOW }),
        );

        await events.update(event.id, { priceMinor: 9999 });

        await expect(bookings.findById(booking.id)).resolves.toMatchObject({
          unitPriceMinor: 1000,
          totalPriceMinor: 2000,
        });
      });
    });

    describe('concurrency (no overbooking)', () => {
      it('sells exactly the available seats when 30 requests race for 10 seats', async () => {
        const event = await events.create(anEvent({ seatsAvailable: 10 }));
        const users = await Promise.all(Array.from({ length: 5 }, () => createUser()));

        const outcomes = await Promise.all(
          Array.from({ length: 30 }, (_, i) =>
            bookings.book({ userId: users[i % 5]!, eventId: event.id, tickets: 1, now: NOW }),
          ),
        );

        expect(outcomes.filter((o) => o.ok)).toHaveLength(10);
        expect(outcomes.filter((o) => !o.ok).map((o) => !o.ok && o.reason)).toEqual(
          Array(20).fill('INSUFFICIENT_SEATS'),
        );
        expect(await seatsLeft(event.id)).toBe(0);
      });

      it('never sells more than the stock with mixed ticket counts', async () => {
        const event = await events.create(anEvent({ seatsAvailable: 20 }));

        const outcomes = await Promise.all(
          Array.from({ length: 25 }, (_, i) =>
            bookings.book({ userId: alice, eventId: event.id, tickets: (i % 3) + 1, now: NOW }),
          ),
        );

        const sold = outcomes.reduce((sum, o) => sum + (o.ok ? o.booking.tickets : 0), 0);
        expect(sold).toBeLessThanOrEqual(20);
        expect(await seatsLeft(event.id)).toBe(20 - sold);
      });
    });

    describe('booking for a support request', () => {
      it('links the booking to the request in the same step', async () => {
        const event = await events.create(anEvent({ seatsAvailable: 100 }));
        const request = await createSupportRequest(alice, event.id);

        const booking = booked(
          await bookings.book({
            userId: alice,
            eventId: event.id,
            tickets: 30,
            now: NOW,
            forSupportRequestId: request,
          }),
        );

        expect(await supportRequestBookingId(request)).toBe(booking.id);
      });

      it('books a request once when staff race, even for different accounts', async () => {
        const event = await events.create(anEvent({ seatsAvailable: 100 }));
        const request = await createSupportRequest(alice, event.id);
        const bob = await createUser();

        const outcomes = await Promise.all(
          Array.from({ length: 6 }, (_, i) =>
            bookings.book({
              userId: i % 2 ? bob : alice,
              eventId: event.id,
              tickets: 10,
              now: NOW,
              forSupportRequestId: request,
            }),
          ),
        );

        const won = outcomes.filter((o) => o.ok);
        expect(won).toHaveLength(1);
        expect(outcomes.filter((o) => !o.ok).map((o) => !o.ok && o.reason)).toEqual(
          Array(5).fill('SUPPORT_REQUEST_BOOKED'),
        );
        expect(await seatsLeft(event.id)).toBe(90);
        expect(await supportRequestBookingId(request)).toBe(booked(won[0]!).id);
      });
    });

    describe('ticket limit per person per event', () => {
      const limited = (eventId: string, tickets: number, userId = alice) =>
        bookings.book({ userId, eventId, tickets, now: NOW, maxTicketsPerUser: 10 });

      it('counts everything the person already holds for the event', async () => {
        const event = await events.create(anEvent({ seatsAvailable: 100 }));
        booked(await limited(event.id, 6));

        await expect(limited(event.id, 5)).resolves.toEqual({
          ok: false,
          reason: 'TICKET_LIMIT',
          limit: 10,
          held: 6,
        });
        expect(await seatsLeft(event.id)).toBe(94);
        booked(await limited(event.id, 4)); // exactly up to the limit is fine
      });

      it('does not count cancelled bookings or other people', async () => {
        const event = await events.create(anEvent({ seatsAvailable: 100 }));
        const first = booked(await limited(event.id, 10));
        await bookings.cancel(first.id, NOW);

        booked(await limited(event.id, 10));
        booked(await limited(event.id, 10, await createUser()));
      });

      it('holds under concurrency: one person racing 5 bookings of 3 gets at most 10', async () => {
        const event = await events.create(anEvent({ seatsAvailable: 100 }));

        const outcomes = await Promise.all(Array.from({ length: 5 }, () => limited(event.id, 3)));

        expect(outcomes.filter((o) => o.ok)).toHaveLength(3);
        expect(await seatsLeft(event.id)).toBe(91);
      });

      it('applies no limit when none is given (staff booking for a customer)', async () => {
        const event = await events.create(anEvent({ seatsAvailable: 100 }));

        booked(await bookings.book({ userId: alice, eventId: event.id, tickets: 50, now: NOW }));
      });

      it('records who made a booking on a customer’s behalf', async () => {
        const staff = await createUser();
        const event = await events.create(anEvent({ seatsAvailable: 100 }));

        const booking = booked(
          await bookings.book({
            userId: alice,
            eventId: event.id,
            tickets: 20,
            now: NOW,
            bookedById: staff,
          }),
        );

        expect(booking.bookedById).toBe(staff);
        // Alice now holds 20 (bulk tickets count toward her limit); someone else books normally.
        expect(booked(await limited(event.id, 1, await createUser())).bookedById).toBeNull();
      });
    });

    describe('idempotency', () => {
      it('replays the original booking for a repeated key and takes seats once', async () => {
        const event = await events.create(anEvent({ seatsAvailable: 10 }));
        const request = {
          userId: alice,
          eventId: event.id,
          tickets: 2,
          now: NOW,
          idempotencyKey: 'k-1',
        };

        const first = booked(await bookings.book(request));
        const second = await bookings.book(request);

        expect(second).toEqual({ ok: true, replayed: true, booking: first });
        expect(await seatsLeft(event.id)).toBe(8);
      });

      it('creates one booking when the same key is sent concurrently', async () => {
        const event = await events.create(anEvent({ seatsAvailable: 10 }));
        const request = {
          userId: alice,
          eventId: event.id,
          tickets: 2,
          now: NOW,
          idempotencyKey: 'k-2',
        };

        const outcomes = await Promise.all(Array.from({ length: 5 }, () => bookings.book(request)));

        expect(new Set(outcomes.map((o) => booked(o).id)).size).toBe(1);
        expect(await seatsLeft(event.id)).toBe(8);
      });

      it('scopes keys per user', async () => {
        const event = await events.create(anEvent({ seatsAvailable: 10 }));
        const bob = await createUser();

        const a = booked(
          await bookings.book({
            userId: alice,
            eventId: event.id,
            tickets: 1,
            now: NOW,
            idempotencyKey: 'same',
          }),
        );
        const b = booked(
          await bookings.book({
            userId: bob,
            eventId: event.id,
            tickets: 1,
            now: NOW,
            idempotencyKey: 'same',
          }),
        );

        expect(a.id).not.toBe(b.id);
        expect(await seatsLeft(event.id)).toBe(8);
      });

      it('refuses to reuse a key for a different booking', async () => {
        const event = await events.create(anEvent({ seatsAvailable: 10 }));
        await bookings.book({
          userId: alice,
          eventId: event.id,
          tickets: 1,
          now: NOW,
          idempotencyKey: 'k-3',
        });

        const outcome = await bookings.book({
          userId: alice,
          eventId: event.id,
          tickets: 5,
          now: NOW,
          idempotencyKey: 'k-3',
        });

        expect(outcome).toEqual({ ok: false, reason: 'IDEMPOTENCY_KEY_REUSED' });
        expect(await seatsLeft(event.id)).toBe(9);
      });
    });

    describe('listForUser', () => {
      it("returns only the user's bookings, newest first, with an event summary", async () => {
        const bob = await createUser();
        const rock = await events.create(anEvent({ code: 'ROCK' }));
        const jazz = await events.create(anEvent({ code: 'JAZZ', name: 'Jazz Night' }));
        await bookings.book({ userId: alice, eventId: rock.id, tickets: 1, now: NOW });
        await bookings.book({
          userId: alice,
          eventId: jazz.id,
          tickets: 2,
          now: minutesAfter(NOW, 5),
        });
        await bookings.book({ userId: bob, eventId: rock.id, tickets: 1, now: NOW });

        const list = await bookings.listForUser(alice);

        expect(list.map((b) => [b.event.code, b.tickets])).toEqual([
          ['JAZZ', 2],
          ['ROCK', 1],
        ]);
        expect(list[0]?.event).toEqual({
          id: jazz.id,
          code: 'JAZZ',
          name: 'Jazz Night',
          venue: jazz.venue,
          category: jazz.category,
          startsAt: jazz.startsAt,
          timezone: jazz.timezone,
        });
      });

      it('is empty for a user without bookings', async () => {
        await expect(bookings.listForUser(alice)).resolves.toEqual([]);
        expect(await bookings.countForUser(alice)).toBe(0);
      });

      it("pages a user's bookings, newest first, and counts them", async () => {
        const event = await events.create(anEvent({ seatsAvailable: 50 }));
        for (let i = 1; i <= 3; i++) {
          await bookings.book({
            userId: alice,
            eventId: event.id,
            tickets: i,
            now: minutesAfter(NOW, i),
          });
        }

        const page = await bookings.listForUser(alice, { skip: 1, take: 1 });

        expect(page.map((b) => b.tickets)).toEqual([2]);
        expect(await bookings.countForUser(alice)).toBe(3);
      });
    });

    describe('cancel (BR-5)', () => {
      it('marks the booking cancelled and returns its seats', async () => {
        const event = await events.create(anEvent({ seatsAvailable: 10 }));
        const booking = booked(
          await bookings.book({ userId: alice, eventId: event.id, tickets: 4, now: NOW }),
        );
        const later = minutesAfter(NOW, 10);

        const outcome = await bookings.cancel(booking.id, later);

        expect(outcome).toEqual({
          ok: true,
          booking: { ...booking, status: 'CANCELLED', cancelledAt: later },
        });
        expect(await seatsLeft(event.id)).toBe(10);
      });

      it('cannot cancel twice, and seats come back only once', async () => {
        const event = await events.create(anEvent({ seatsAvailable: 10 }));
        const booking = booked(
          await bookings.book({ userId: alice, eventId: event.id, tickets: 4, now: NOW }),
        );
        await bookings.cancel(booking.id, NOW);

        await expect(bookings.cancel(booking.id, NOW)).resolves.toEqual({
          ok: false,
          reason: 'ALREADY_CANCELLED',
        });
        expect(await seatsLeft(event.id)).toBe(10);
      });

      it('returns seats once even when two cancels race', async () => {
        const event = await events.create(anEvent({ seatsAvailable: 10 }));
        const booking = booked(
          await bookings.book({ userId: alice, eventId: event.id, tickets: 4, now: NOW }),
        );

        const outcomes = await Promise.all([
          bookings.cancel(booking.id, NOW),
          bookings.cancel(booking.id, NOW),
        ]);

        expect(outcomes.filter((o) => o.ok)).toHaveLength(1);
        expect(await seatsLeft(event.id)).toBe(10);
      });

      it('cannot cancel once the event has started', async () => {
        const event = await events.create(
          anEvent({ startsAt: minutesAfter(NOW, 30), seatsAvailable: 10 }),
        );
        const booking = booked(
          await bookings.book({ userId: alice, eventId: event.id, tickets: 1, now: NOW }),
        );

        const outcome = await bookings.cancel(booking.id, minutesAfter(NOW, 30));

        expect(outcome).toEqual({ ok: false, reason: 'EVENT_STARTED' });
        await expect(bookings.findById(booking.id)).resolves.toMatchObject({ status: 'CONFIRMED' });
      });

      it('reports unknown bookings', async () => {
        await expect(bookings.cancel('00000000-0000-0000-0000-000000000000', NOW)).resolves.toEqual(
          {
            ok: false,
            reason: 'NOT_FOUND',
          },
        );
      });
    });

    describe('interaction with events', () => {
      it('deleting an event cancels its confirmed bookings only', async () => {
        const doomed = await events.create(anEvent({ code: 'DOOMED' }));
        const kept = await events.create(anEvent({ code: 'KEPT' }));
        const lost = booked(
          await bookings.book({ userId: alice, eventId: doomed.id, tickets: 1, now: NOW }),
        );
        const safe = booked(
          await bookings.book({ userId: alice, eventId: kept.id, tickets: 1, now: NOW }),
        );
        const deletedAt = minutesAfter(NOW, 1);

        await events.softDelete(doomed.id, deletedAt);

        await expect(bookings.findById(lost.id)).resolves.toMatchObject({
          status: 'CANCELLED',
          cancelledAt: deletedAt,
        });
        await expect(bookings.findById(safe.id)).resolves.toMatchObject({ status: 'CONFIRMED' });
        // Booking history still shows what was booked, even though the event is gone.
        expect((await bookings.listForUser(alice)).map((b) => b.event.code).sort()).toEqual([
          'DOOMED',
          'KEPT',
        ]);
      });

      it('addSeats increases stock for live events only', async () => {
        const event = await events.create(anEvent({ seatsAvailable: 0 }));

        await expect(events.addSeats(event.id, 50)).resolves.toMatchObject({ seatsAvailable: 50 });
        await events.softDelete(event.id, NOW);
        await expect(events.addSeats(event.id, 50)).resolves.toBeNull();
      });
    });
  });
}
