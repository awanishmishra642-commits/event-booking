import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AS_ADMIN, buildTestApp } from './helpers/test-app.js';

const AS_SUPPORT = { Authorization: 'Bearer token:support-1:SUPPORT' };

/** Lists that grow without end come in pages: { data, meta }. */
describe('paged lists', () => {
  const setup = async () => {
    const ctx = buildTestApp();
    const res = await request(ctx.app)
      .post('/api/auth/register')
      .send({ name: 'Alice', email: 'alice@example.com', password: 'Sup3r-secret' });
    const asAlice = { Authorization: `Bearer ${res.body.token}` };
    const event = await request(ctx.app).post('/api/events').set(AS_ADMIN).send({
      code: 'GIG',
      name: 'Gig',
      venue: 'Hall',
      category: 'CONCERT',
      startsAt: '2030-06-01T19:30:00Z',
      price: 100,
      seatsAvailable: 100,
    });
    for (let i = 0; i < 3; i++) {
      await request(ctx.app)
        .post(`/api/events/${event.body.id}/book`)
        .set(asAlice)
        .send({ tickets: 1 });
      await request(ctx.app)
        .post('/api/support/requests')
        .set(asAlice)
        .send({ kind: 'GENERAL', message: `Question ${i}` });
    }
    return { ctx, asAlice };
  };

  it.each([
    ['my bookings', '/api/bookings/me', 'alice'],
    ['my support requests', '/api/support/requests/mine', 'alice'],
    ['the support inbox', '/api/support/requests?status=OPEN', 'support'],
  ])('pages %s with totals', async (_name, path, who) => {
    const { ctx, asAlice } = await setup();
    const as = who === 'alice' ? asAlice : AS_SUPPORT;
    const sep = path.includes('?') ? '&' : '?';

    const first = await request(ctx.app).get(path).set(as);
    expect(first.body.meta).toEqual({ page: 1, pageSize: 20, total: 3, totalPages: 1 });
    expect(first.body.data).toHaveLength(3);

    const second = await request(ctx.app).get(`${path}${sep}page=2&pageSize=2`).set(as);
    expect(second.status).toBe(200);
    expect(second.body.data).toHaveLength(1);
    expect(second.body.meta).toEqual({ page: 2, pageSize: 2, total: 3, totalPages: 2 });

    for (const bad of ['pageSize=0', 'pageSize=101', 'page=0', 'page=x']) {
      expect((await request(ctx.app).get(`${path}${sep}${bad}`).set(as)).status).toBe(400);
    }
  });
});
