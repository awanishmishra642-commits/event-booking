import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { AS_ADMIN, buildTestApp } from '../helpers/test-app.js';

const AS_SUPPORT = { Authorization: 'Bearer token:support-1:SUPPORT' };
const settle = () => new Promise((resolve) => setImmediate(resolve));

/** Customers hear about what happens, without checking the site. */
describe('email notifications', () => {
  let ctx: ReturnType<typeof buildTestApp>;
  let asAlice: { Authorization: string };
  let eventId: string;

  beforeEach(async () => {
    ctx = buildTestApp();
    const res = await request(ctx.app)
      .post('/api/auth/register')
      .send({ name: 'Alice Rao', email: 'alice@example.com', password: 'Sup3r-secret' });
    asAlice = { Authorization: `Bearer ${res.body.token}` };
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
    await settle();
    ctx.mailer.sent.length = 0; // forget the sign-up email
  });

  it('confirms a booking by email', async () => {
    await request(ctx.app).post(`/api/events/${eventId}/book`).set(asAlice).send({ tickets: 3 });
    await settle();

    expect(ctx.mailer.sent).toHaveLength(1);
    const mail = ctx.mailer.sent[0]!;
    expect(mail).toMatchObject({ to: 'alice@example.com', subject: 'Your tickets for Big Gig' });
    expect(mail.text).toContain('3 tickets');
    expect(mail.text).toContain('Arena');
    expect(mail.text).toContain('http://localhost:5173/bookings');
  });

  it('tells the customer when support replies, resolves, and books their group', async () => {
    const { body: created } = await request(ctx.app)
      .post('/api/support/requests')
      .set(asAlice)
      .send({ kind: 'BULK_BOOKING', eventId, tickets: 20, message: 'Team outing' });
    const post = (path: string, body: object = {}) =>
      request(ctx.app)
        .post(`/api/support/requests/${created.id}${path}`)
        .set(AS_SUPPORT)
        .send(body);

    await post('/messages', { body: 'Front rows OK?' });
    await post('/book');
    await post('/resolve');
    await settle();

    expect(ctx.mailer.sent.map((m) => [m.to, m.subject])).toEqual([
      ['alice@example.com', 'Support replied: Group booking · Big Gig · 20 tickets'],
      ['alice@example.com', 'Your tickets for Big Gig'],
      ['alice@example.com', 'Support replied: Group booking · Big Gig · 20 tickets'],
      ['alice@example.com', 'Did we solve it? Group booking · Big Gig · 20 tickets'],
    ]);
    expect(ctx.mailer.sent[0]!.text).toContain('Front rows OK?');
    expect(ctx.mailer.sent[0]!.text).toContain('http://localhost:5173/support');
  });

  it('does not email the customer about their own messages, and a failed email harms nothing', async () => {
    const { body: created } = await request(ctx.app)
      .post('/api/support/requests')
      .set(asAlice)
      .send({ kind: 'GENERAL', message: 'Parking?' });
    await request(ctx.app)
      .post(`/api/support/requests/${created.id}/messages`)
      .set(asAlice)
      .send({ body: 'Anyone?' });
    await settle();
    expect(ctx.mailer.sent).toEqual([]);

    ctx.mailer.failNext = true;
    const booked = await request(ctx.app)
      .post(`/api/events/${eventId}/book`)
      .set(asAlice)
      .send({ tickets: 1 });
    await settle();
    expect(booked.status).toBe(201);
  });
});
