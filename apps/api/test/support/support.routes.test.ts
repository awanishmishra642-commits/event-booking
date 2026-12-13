import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { AS_ADMIN, buildTestApp } from '../helpers/test-app.js';

const AS_SUPPORT = { Authorization: 'Bearer token:support-1:SUPPORT' };

describe('/api/support/requests', () => {
  let ctx: ReturnType<typeof buildTestApp>;
  let asAlice: { Authorization: string };
  let asBob: { Authorization: string };
  let eventId: string;

  const register = async (name: string) => {
    const res = await request(ctx.app)
      .post('/api/auth/register')
      .send({ name, email: `${name.toLowerCase()}@example.com`, password: 'Passw0rd-123' });
    return { Authorization: `Bearer ${res.body.token}` };
  };

  beforeEach(async () => {
    ctx = buildTestApp();
    asAlice = await register('Alice');
    asBob = await register('Bob');
    const event = await request(ctx.app).post('/api/events').set(AS_ADMIN).send({
      code: 'BIG-GIG',
      name: 'Big Gig',
      venue: 'Arena',
      category: 'CONCERT',
      startsAt: '2030-06-01T19:30:00Z',
      price: 500,
      seatsAvailable: 1000,
    });
    eventId = event.body.id;
  });

  const bulk = {
    kind: 'BULK_BOOKING',
    tickets: 40,
    contactEmail: 'alice@example.com',
    message: 'Company outing for 40 people',
  };
  const ask = (as: { Authorization: string }, body: object) =>
    request(ctx.app).post('/api/support/requests').set(as).send(body);
  const askBulk = () => ask(asAlice, { ...bulk, eventId });
  const askGeneral = () => ask(asAlice, { kind: 'GENERAL', message: 'Is there parking?' });
  const post = (path: string, as: { Authorization: string }, body: object = {}) =>
    request(ctx.app).post(`/api/support/requests${path}`).set(as).send(body);

  describe('asking', () => {
    it('lets a customer ask for a bulk booking for an account email', async () => {
      const res = await askBulk();

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        kind: 'BULK_BOOKING',
        tickets: 40,
        contactEmail: 'alice@example.com',
        message: 'Company outing for 40 people',
        status: 'OPEN',
        bookingId: null,
        messages: [],
        event: { id: eventId, code: 'BIG-GIG', name: 'Big Gig' },
        user: { name: 'Alice', email: 'alice@example.com' },
      });
    });

    it.each([
      ['no event', { ...bulk }, 'eventId'],
      ['10 or fewer tickets', { ...bulk, tickets: 10 }, 'tickets'],
      ['a malformed account email', { ...bulk, contactEmail: 'nope' }, 'contactEmail'],
      ['an empty message', { ...bulk, message: '  ' }, 'message'],
    ])('rejects a bulk request with %s', async (_case, body, field) => {
      const res = await ask(asAlice, {
        eventId,
        ...body,
        ...(field === 'eventId' && { eventId: undefined }),
      });

      expect(res.status).toBe(400);
      expect(res.body.error.details.fields.map((f: { field: string }) => f.field)).toContain(field);
    });

    it('accepts a general question without an event, and 404s an unknown event', async () => {
      const general = await askGeneral();
      expect(general.status).toBe(201);
      expect(general.body).toMatchObject({ event: null, contactEmail: null });

      const unknown = await ask(asAlice, {
        ...bulk,
        eventId: '00000000-0000-4000-8000-000000000000',
      });
      expect(unknown.status).toBe(404);
    });

    it('shows customers only their own requests, and staff an inbox by status', async () => {
      await askBulk();

      const alice = await request(ctx.app).get('/api/support/requests/mine').set(asAlice);
      const bob = await request(ctx.app).get('/api/support/requests/mine').set(asBob);
      expect(alice.body.data).toHaveLength(1);
      expect(bob.body.data).toEqual([]);

      for (const staff of [AS_SUPPORT, AS_ADMIN]) {
        const inbox = await request(ctx.app).get('/api/support/requests?status=OPEN').set(staff);
        expect(inbox.status).toBe(200);
        expect(inbox.body.data[0].user).toMatchObject({ name: 'Alice' });
      }
      expect((await request(ctx.app).get('/api/support/requests').set(asAlice)).status).toBe(403);
      expect(
        (await request(ctx.app).get('/api/support/requests?status=NOPE').set(AS_SUPPORT)).status,
      ).toBe(400);
    });

    it('needs a login', async () => {
      expect((await request(ctx.app).get('/api/support/requests/mine')).status).toBe(401);
    });
  });

  describe('the conversation', () => {
    it('lets support and the customer write back and forth without closing it', async () => {
      const { body: created } = await askGeneral();

      const reply = await post(`/${created.id}/messages`, AS_SUPPORT, {
        body: 'Yes, at the back.',
      });
      expect(reply.status).toBe(201);
      expect(reply.body).toMatchObject({ status: 'OPEN' });
      expect(reply.body.messages).toEqual([
        expect.objectContaining({ body: 'Yes, at the back.', fromStaff: true }),
      ]);

      const back = await post(`/${created.id}/messages`, asAlice, { body: 'Is it free?' });
      expect(back.status).toBe(201);
      expect(back.body.messages.map((m: { fromStaff: boolean }) => m.fromStaff)).toEqual([
        true,
        false,
      ]);
    });

    it('keeps other customers out of a conversation, and rejects empty messages', async () => {
      const { body: created } = await askGeneral();

      expect((await post(`/${created.id}/messages`, asBob, { body: 'Hi' })).status).toBe(404);
      expect((await post(`/${created.id}/messages`, asAlice, { body: ' ' })).status).toBe(400);
      expect((await post('/not-a-uuid/messages', asAlice, { body: 'Hi' })).status).toBe(404);
    });
  });

  describe('resolving, feedback and reopening', () => {
    it('support resolves; the customer confirms and the request closes', async () => {
      const { body: created } = await askGeneral();

      const resolved = await post(`/${created.id}/resolve`, AS_SUPPORT);
      expect(resolved.status).toBe(200);
      expect(resolved.body.status).toBe('RESOLVED');
      expect((await post(`/${created.id}/resolve`, AS_SUPPORT)).status).toBe(409);

      const closed = await post(`/${created.id}/feedback`, asAlice, { resolved: true });
      expect(closed.status).toBe(200);
      expect(closed.body.status).toBe('CLOSED');

      // A closed request takes no more messages or feedback.
      const late = await post(`/${created.id}/messages`, asAlice, { body: 'One more thing' });
      expect(late.status).toBe(409);
      expect(late.body.error.code).toBe('SUPPORT_REQUEST_STATE');
      expect((await post(`/${created.id}/feedback`, asAlice, { resolved: false })).status).toBe(
        409,
      );
    });

    it('the customer says it is not solved: the request reopens with their message', async () => {
      const { body: created } = await askGeneral();
      await post(`/${created.id}/resolve`, AS_SUPPORT);

      const reopened = await post(`/${created.id}/feedback`, asAlice, {
        resolved: false,
        message: 'The car park was full.',
      });

      expect(reopened.status).toBe(200);
      expect(reopened.body.status).toBe('OPEN');
      expect(reopened.body.messages.at(-1)).toMatchObject({
        body: 'The car park was full.',
        fromStaff: false,
      });
      const inbox = await request(ctx.app).get('/api/support/requests?status=OPEN').set(AS_SUPPORT);
      expect(inbox.body.data.map((r: { id: string }) => r.id)).toContain(created.id);
    });

    it('only the author gives feedback, only after it is resolved; only staff resolve', async () => {
      const { body: created } = await askGeneral();

      expect((await post(`/${created.id}/feedback`, asAlice, { resolved: true })).status).toBe(409);
      expect((await post(`/${created.id}/resolve`, asAlice)).status).toBe(403);
      await post(`/${created.id}/resolve`, AS_SUPPORT);
      expect((await post(`/${created.id}/feedback`, asBob, { resolved: true })).status).toBe(404);
      expect((await post(`/${created.id}/feedback`, asAlice, {})).status).toBe(400);
    });
  });

  describe('support books a bulk request', () => {
    it("books the tickets on the account's email; they show in that customer's bookings", async () => {
      const { body: created } = await askBulk();

      const res = await post(`/${created.id}/book`, AS_SUPPORT);

      expect(res.status).toBe(200);
      expect(res.body.bookingId).toEqual(expect.any(String));
      expect(res.body.messages.at(-1)).toMatchObject({
        fromStaff: true,
        body: 'Booked 40 tickets for Big Gig on alice@example.com.',
      });
      const mine = await request(ctx.app).get('/api/bookings/me').set(asAlice);
      expect(mine.body.data).toEqual([
        expect.objectContaining({ id: res.body.bookingId, tickets: 40, status: 'CONFIRMED' }),
      ]);
      const event = await request(ctx.app).get(`/api/events/${eventId}`).set(asAlice);
      expect(event.body.seatsAvailable).toBe(960);

      // Booking twice would double the order.
      const again = await post(`/${created.id}/book`, AS_SUPPORT);
      expect(again.status).toBe(409);
      expect(again.body.error.code).toBe('SUPPORT_REQUEST_STATE');
    });

    it('without an account email, books on the account of whoever asked', async () => {
      const { body: created } = await ask(asAlice, { ...bulk, eventId, contactEmail: undefined });
      expect(created.contactEmail).toBeNull();

      const res = await post(`/${created.id}/book`, AS_SUPPORT);

      expect(res.status).toBe(200);
      expect(res.body.messages.at(-1).body).toBe(
        'Booked 40 tickets for Big Gig on alice@example.com.',
      );
      const mine = await request(ctx.app).get('/api/bookings/me').set(asAlice);
      expect(mine.body.data).toEqual([expect.objectContaining({ tickets: 40 })]);
    });

    it('lets support change the number of tickets and the account before booking', async () => {
      const { body: created } = await askBulk();

      const res = await post(`/${created.id}/book`, AS_SUPPORT, {
        tickets: 22,
        email: ' BOB@example.com ',
      });

      expect(res.status).toBe(200);
      expect(res.body.messages.at(-1).body).toBe(
        'Booked 22 tickets for Big Gig on bob@example.com.',
      );
      const bob = await request(ctx.app).get('/api/bookings/me').set(asBob);
      expect(bob.body.data).toEqual([expect.objectContaining({ tickets: 22 })]);
      const alice = await request(ctx.app).get('/api/bookings/me').set(asAlice);
      expect(alice.body.data).toEqual([]);
    });

    it.each([
      ['no tickets', { tickets: 0 }, 'tickets'],
      ['part of a ticket', { tickets: 2.5 }, 'tickets'],
      ['a malformed email', { email: 'nope' }, 'email'],
    ])('rejects booking with %s', async (_case, body, field) => {
      const { body: created } = await askBulk();

      const res = await post(`/${created.id}/book`, AS_SUPPORT, body);

      expect(res.status).toBe(400);
      expect(res.body.error.details.fields.map((f: { field: string }) => f.field)).toContain(field);
    });

    it('can book for another registered account', async () => {
      const { body: created } = await ask(asAlice, {
        ...bulk,
        eventId,
        contactEmail: 'BOB@example.com',
      });

      await post(`/${created.id}/book`, AS_SUPPORT);

      const bob = await request(ctx.app).get('/api/bookings/me').set(asBob);
      expect(bob.body.data).toHaveLength(1);
    });

    it('explains when no account uses the email, or seats run out', async () => {
      const { body: stranger } = await ask(asAlice, {
        ...bulk,
        eventId,
        contactEmail: 'nobody@example.com',
      });
      const noAccount = await post(`/${stranger.id}/book`, AS_SUPPORT);
      expect(noAccount.status).toBe(404);
      expect(noAccount.body.error.message).toMatch(/nobody@example.com/);

      const { body: huge } = await ask(asAlice, { ...bulk, eventId, tickets: 5000 });
      const tooMany = await post(`/${huge.id}/book`, AS_SUPPORT);
      expect(tooMany.status).toBe(409);
      expect(tooMany.body.error.code).toBe('INSUFFICIENT_SEATS');
    });

    it('is for staff, and only for bulk requests', async () => {
      const { body: created } = await askBulk();
      const { body: question } = await askGeneral();

      expect((await post(`/${created.id}/book`, asAlice)).status).toBe(403);
      expect((await post(`/${question.id}/book`, AS_SUPPORT)).status).toBe(409);
    });
  });

  describe('when two people act at the same moment', () => {
    it('books a group request once, even if agents pick different accounts', async () => {
      const { body: created } = await askBulk();

      const results = await Promise.all([
        post(`/${created.id}/book`, AS_SUPPORT),
        post(`/${created.id}/book`, AS_SUPPORT, { email: 'bob@example.com' }),
        post(`/${created.id}/book`, AS_SUPPORT),
      ]);

      expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
      const alice = await request(ctx.app).get('/api/bookings/me').set(asAlice);
      const bob = await request(ctx.app).get('/api/bookings/me').set(asBob);
      expect(alice.body.data.length + bob.body.data.length).toBe(1);
      const event = await request(ctx.app).get(`/api/events/${eventId}`).set(asAlice);
      expect(event.body.seatsAvailable).toBe(960);
      const mine = await request(ctx.app).get('/api/support/requests/mine').set(asAlice);
      expect(
        mine.body.data[0].messages.filter((m: { body: string }) => m.body.startsWith('Booked')),
      ).toHaveLength(1);
    });

    it('resolves a request once', async () => {
      const { body: created } = await askGeneral();

      const results = await Promise.all([
        post(`/${created.id}/resolve`, AS_SUPPORT),
        post(`/${created.id}/resolve`, AS_SUPPORT),
      ]);

      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    });

    it('takes one answer when "yes" and "no" arrive together', async () => {
      const { body: created } = await askGeneral();
      await post(`/${created.id}/resolve`, AS_SUPPORT);

      const results = await Promise.all([
        post(`/${created.id}/feedback`, asAlice, { resolved: true }),
        post(`/${created.id}/feedback`, asAlice, { resolved: false, message: 'Still broken' }),
      ]);

      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      const mine = await request(ctx.app).get('/api/support/requests/mine').set(asAlice);
      const winner = results.find((r) => r.status === 200)!.body;
      expect(mine.body.data[0].status).toBe(winner.status);
      // A losing "no" must not leave its message behind.
      expect(
        mine.body.data[0].messages.some((m: { body: string }) => m.body === 'Still broken'),
      ).toBe(winner.status === 'OPEN');
    });
  });
});
