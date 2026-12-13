import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AS_ADMIN, buildTestApp } from './helpers/test-app.js';

const AS_SUPPORT = { Authorization: 'Bearer token:support-1:SUPPORT' };

/** Abuse limits per customer account, so one person cannot empty an event or flood support. */
describe('rate limits on customer actions', () => {
  const setup = async (overrides: Parameters<typeof buildTestApp>[0]) => {
    const ctx = buildTestApp(overrides);
    const register = async (name: string) => {
      const res = await request(ctx.app)
        .post('/api/auth/register')
        .send({ name, email: `${name}@example.com`, password: 'Passw0rd-123' });
      return { Authorization: `Bearer ${res.body.token}` };
    };
    const event = await request(ctx.app).post('/api/events').set(AS_ADMIN).send({
      code: 'GIG',
      name: 'Gig',
      venue: 'Hall',
      category: 'CONCERT',
      startsAt: '2030-06-01T19:30:00Z',
      price: 100,
      seatsAvailable: 1000,
    });
    return { ctx, register, eventId: event.body.id as string };
  };

  it('limits bookings, messages and feedback per customer, not per site', async () => {
    const { ctx, register, eventId } = await setup({
      actionRateLimit: { windowMs: 60_000, limit: 2 },
    });
    const alice = await register('alice');
    const bob = await register('bob');
    const book = (as: { Authorization: string }) =>
      request(ctx.app).post(`/api/events/${eventId}/book`).set(as).send({ tickets: 1 });

    expect((await book(alice)).status).toBe(201);
    expect((await book(alice)).status).toBe(201);
    const third = await book(alice);
    expect(third.status).toBe(429);
    expect(third.body.error).toMatchObject({ code: 'RATE_LIMITED' });
    expect(third.headers.ratelimit).toBeDefined();

    expect((await book(bob)).status).toBe(201);
  });

  it('does not limit support staff answering customers', async () => {
    const { ctx, register } = await setup({ actionRateLimit: { windowMs: 60_000, limit: 1 } });
    const alice = await register('alice');
    const { body: created } = await request(ctx.app)
      .post('/api/support/requests')
      .set(alice)
      .send({ kind: 'GENERAL', message: 'Hi' });
    const reply = () =>
      request(ctx.app)
        .post(`/api/support/requests/${created.id}/messages`)
        .set(AS_SUPPORT)
        .send({ body: 'Hello' });

    for (let i = 0; i < 3; i++) expect((await reply()).status).toBe(201);
  });

  it('limits how many support requests a customer opens', async () => {
    const { ctx, register } = await setup({
      supportRequestRateLimit: { windowMs: 3_600_000, limit: 1 },
    });
    const alice = await register('alice');
    const ask = () =>
      request(ctx.app)
        .post('/api/support/requests')
        .set(alice)
        .send({ kind: 'GENERAL', message: 'Hi' });

    expect((await ask()).status).toBe(201);
    expect((await ask()).status).toBe(429);
  });
});
