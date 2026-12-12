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

  const bulk = { kind: 'BULK_BOOKING', tickets: 40, message: 'Company outing for 40 people' };

  it('lets a customer ask for a bulk booking', async () => {
    const res = await request(ctx.app)
      .post('/api/support/requests')
      .set(asAlice)
      .send({ ...bulk, eventId });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      kind: 'BULK_BOOKING',
      tickets: 40,
      message: 'Company outing for 40 people',
      status: 'OPEN',
      response: null,
      event: { id: eventId, code: 'BIG-GIG', name: 'Big Gig' },
    });
  });

  it.each([
    ['no event', { ...bulk }, 'eventId'],
    ['10 or fewer tickets', { ...bulk, tickets: 10 }, 'tickets'],
    ['an empty message', { ...bulk, message: '  ' }, 'message'],
  ])('rejects a bulk request with %s', async (_case, body, field) => {
    const res = await request(ctx.app)
      .post('/api/support/requests')
      .set(asAlice)
      .send({ eventId, ...body, ...(field === 'eventId' && { eventId: undefined }) });

    expect(res.status).toBe(400);
    expect(res.body.error.details.fields.map((f: { field: string }) => f.field)).toContain(field);
  });

  it('accepts a general question without an event, and 404s an unknown event', async () => {
    const general = await request(ctx.app)
      .post('/api/support/requests')
      .set(asAlice)
      .send({ kind: 'GENERAL', message: 'Do you have wheelchair access?' });
    expect(general.status).toBe(201);
    expect(general.body.event).toBeNull();

    const unknown = await request(ctx.app)
      .post('/api/support/requests')
      .set(asAlice)
      .send({ ...bulk, eventId: '00000000-0000-4000-8000-000000000000' });
    expect(unknown.status).toBe(404);
  });

  it('shows customers only their own requests', async () => {
    await request(ctx.app)
      .post('/api/support/requests')
      .set(asAlice)
      .send({ ...bulk, eventId });

    const alice = await request(ctx.app).get('/api/support/requests/mine').set(asAlice);
    const bob = await request(ctx.app).get('/api/support/requests/mine').set(asBob);

    expect(alice.body.data).toHaveLength(1);
    expect(bob.body.data).toEqual([]);
  });

  it('gives staff an inbox with who asked, and keeps customers out of it', async () => {
    await request(ctx.app)
      .post('/api/support/requests')
      .set(asAlice)
      .send({ ...bulk, eventId });

    for (const staff of [AS_SUPPORT, AS_ADMIN]) {
      const inbox = await request(ctx.app).get('/api/support/requests?status=OPEN').set(staff);
      expect(inbox.status).toBe(200);
      expect(inbox.body.data[0].user).toEqual({
        id: expect.any(String),
        name: 'Alice',
        email: 'alice@example.com',
      });
    }
    expect((await request(ctx.app).get('/api/support/requests').set(asAlice)).status).toBe(403);
  });

  it('lets staff reply and resolve a request; the customer sees the reply', async () => {
    const created = await request(ctx.app)
      .post('/api/support/requests')
      .set(asAlice)
      .send({ ...bulk, eventId });

    const res = await request(ctx.app)
      .patch(`/api/support/requests/${created.body.id}`)
      .set(AS_SUPPORT)
      .send({ status: 'RESOLVED', response: 'Booked 40 seats for you.' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'RESOLVED', response: 'Booked 40 seats for you.' });
    const mine = await request(ctx.app).get('/api/support/requests/mine').set(asAlice);
    expect(mine.body.data[0].response).toBe('Booked 40 seats for you.');

    expect(
      (
        await request(ctx.app)
          .patch(`/api/support/requests/${created.body.id}`)
          .set(asAlice)
          .send({ status: 'RESOLVED' })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(ctx.app)
          .patch('/api/support/requests/not-a-uuid')
          .set(AS_SUPPORT)
          .send({ status: 'RESOLVED' })
      ).status,
    ).toBe(404);
  });

  it('needs a login', async () => {
    expect((await request(ctx.app).get('/api/support/requests/mine')).status).toBe(401);
  });
});
