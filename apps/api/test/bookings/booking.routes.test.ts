import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { AS_ADMIN, AS_OTHER_USER, AS_USER, buildTestApp } from '../helpers/test-app.js';

const MISSING_ID = '00000000-0000-0000-0000-000000000000';

describe('Booking routes', () => {
  let ctx: ReturnType<typeof buildTestApp>;
  let eventId: string;

  beforeEach(async () => {
    ctx = buildTestApp(); // clock: 2030-01-01T12:00Z
    const res = await request(ctx.app).post('/api/events').set(AS_ADMIN).send({
      code: 'ROCK-24',
      name: 'Rock Night',
      venue: 'Arena One',
      category: 'CONCERT',
      startsAt: '2030-01-02T12:00:00Z',
      price: 499.5,
      seatsAvailable: 5,
    });
    eventId = res.body.id;
  });

  const seatsLeft = async () =>
    (await request(ctx.app).get(`/api/events/${eventId}`).set(AS_USER)).body.seatsAvailable;

  const book = (tickets: unknown, headers: Record<string, string> = AS_USER, id = eventId) =>
    request(ctx.app).post(`/api/events/${id}/book`).set(headers).send({ tickets });

  describe('authentication', () => {
    it.each([
      ['post', `/api/events/${MISSING_ID}/book`],
      ['post', `/api/events/${MISSING_ID}/add-seats`],
      ['get', '/api/bookings/me'],
      ['post', `/api/bookings/${MISSING_ID}/cancel`],
    ] as const)('%s %s responds 401 without a token', async (method, path) => {
      expect((await request(ctx.app)[method](path)).status).toBe(401);
    });
  });

  describe('POST /api/events/:id/book', () => {
    it('responds 201 with the booking and takes the seats', async () => {
      const res = await book(2);

      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        id: expect.any(String),
        eventId,
        tickets: 2,
        unitPrice: 499.5,
        totalPrice: 999,
        status: 'CONFIRMED',
        bookedAt: '2030-01-01T12:00:00.000Z',
        cancelledAt: null,
      });
      expect(await seatsLeft()).toBe(3);
    });

    it.each([0, -1, 1.5, '2', null])(
      'responds 400 for tickets=%j and leaves seats unchanged (BR-2)',
      async (tickets) => {
        const res = await book(tickets);

        expect(res.status).toBe(400);
        expect(res.body.error.details.fields[0].field).toBe('tickets');
        expect(await seatsLeft()).toBe(5);
      },
    );

    it('responds 409 INSUFFICIENT_SEATS for more than available, seats unchanged (BR-2)', async () => {
      const res = await book(6);

      expect(res.status).toBe(409);
      expect(res.body.error).toEqual({
        code: 'INSUFFICIENT_SEATS',
        message: 'Only 5 seats left',
        details: { available: 5, requested: 6 },
      });
      expect(await seatsLeft()).toBe(5);
    });

    it('responds 409 EVENT_ALREADY_STARTED once the event has started (BR-3)', async () => {
      ctx.clock.advanceBy({ hours: 24 });

      const res = await book(1);

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('EVENT_ALREADY_STARTED');
    });

    it.each([MISSING_ID, 'not-a-uuid'])('responds 404 for event %s', async (id) => {
      expect((await book(1, AS_USER, id)).status).toBe(404);
    });

    describe('Idempotency-Key', () => {
      it('replays the first booking with 200 and Idempotent-Replayed', async () => {
        const first = await book(2, { ...AS_USER, 'Idempotency-Key': 'retry-1' });

        const retry = await book(2, { ...AS_USER, 'Idempotency-Key': 'retry-1' });

        expect(first.status).toBe(201);
        expect(retry.status).toBe(200);
        expect(retry.headers['idempotent-replayed']).toBe('true');
        expect(retry.body).toEqual(first.body);
        expect(await seatsLeft()).toBe(3);
      });

      it('responds 400 for a malformed key', async () => {
        const res = await book(1, { ...AS_USER, 'Idempotency-Key': 'has spaces' });

        expect(res.status).toBe(400);
        expect(await seatsLeft()).toBe(5);
      });

      it('responds 422 when a key is reused for a different booking', async () => {
        await book(1, { ...AS_USER, 'Idempotency-Key': 'k' });

        const res = await book(3, { ...AS_USER, 'Idempotency-Key': 'k' });

        expect(res.status).toBe(422);
        expect(res.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
      });
    });
  });

  describe('POST /api/events/:id/add-seats (admin only)', () => {
    const addSeats = (seats: unknown, headers = AS_ADMIN, id = eventId) =>
      request(ctx.app).post(`/api/events/${id}/add-seats`).set(headers).send({ seats });

    it('adds seats and returns the updated event', async () => {
      const res = await addSeats(50);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: eventId, seatsAvailable: 55 });
    });

    it('responds 403 for a regular user', async () => {
      expect((await addSeats(50, AS_USER)).status).toBe(403);
      expect(await seatsLeft()).toBe(5);
    });

    it.each([0, -3, 2.5, '50'])('responds 400 for seats=%j', async (seats) => {
      expect((await addSeats(seats)).status).toBe(400);
    });

    it('responds 404 for an unknown event', async () => {
      expect((await addSeats(5, AS_ADMIN, MISSING_ID)).status).toBe(404);
    });
  });

  describe('GET /api/bookings/me', () => {
    it("lists only the caller's bookings with the event and canCancel", async () => {
      await book(1);
      await book(2, AS_OTHER_USER);

      const res = await request(ctx.app).get('/api/bookings/me').set(AS_USER);

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0]).toMatchObject({
        tickets: 1,
        status: 'CONFIRMED',
        canCancel: true,
        event: { id: eventId, code: 'ROCK-24', name: 'Rock Night' },
      });
    });

    it('shows bookings of a deleted event as cancelled', async () => {
      await book(1);
      await request(ctx.app).delete(`/api/events/${eventId}`).set(AS_ADMIN);

      const res = await request(ctx.app).get('/api/bookings/me').set(AS_USER);

      expect(res.body.data[0]).toMatchObject({ status: 'CANCELLED', canCancel: false });
    });
  });

  describe('POST /api/bookings/:id/cancel (BR-5)', () => {
    const cancel = (id: string, headers = AS_USER) =>
      request(ctx.app).post(`/api/bookings/${id}/cancel`).set(headers);

    it('cancels your own booking and returns the seats', async () => {
      const { body: booking } = await book(2);

      const res = await cancel(booking.id);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: booking.id, status: 'CANCELLED' });
      expect(await seatsLeft()).toBe(5);
    });

    it("responds 404 for someone else's booking, the same as for a missing one", async () => {
      const { body: booking } = await book(2);

      const res = await cancel(booking.id, AS_OTHER_USER);

      expect(res.status).toBe(404);
      expect(res.body.error.message).toBe('Booking not found');
      expect(await seatsLeft()).toBe(3);
    });

    it('responds 409 when cancelling twice', async () => {
      const { body: booking } = await book(1);
      await cancel(booking.id);

      const res = await cancel(booking.id);

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('BOOKING_ALREADY_CANCELLED');
      expect(await seatsLeft()).toBe(5);
    });

    it('responds 409 after the event has started', async () => {
      const { body: booking } = await book(1);
      ctx.clock.advanceBy({ hours: 24 });

      const res = await cancel(booking.id);

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('EVENT_ALREADY_STARTED');
    });

    it.each([MISSING_ID, 'not-a-uuid'])('responds 404 for booking %s', async (id) => {
      expect((await cancel(id)).status).toBe(404);
    });
  });
});
