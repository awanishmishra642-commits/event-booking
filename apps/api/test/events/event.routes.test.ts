import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { AS_ADMIN, AS_USER, buildTestApp } from '../helpers/test-app.js';

const MISSING_ID = '00000000-0000-0000-0000-000000000000';

const rockNight = {
  code: 'rock-24',
  name: 'Rock Night',
  venue: 'Arena One',
  category: 'concert',
  startsAt: '2030-06-01T19:30:00Z',
  price: 499.5,
  seatsAvailable: 200,
};

describe('Event routes', () => {
  let ctx: ReturnType<typeof buildTestApp>;

  beforeEach(() => {
    ctx = buildTestApp();
  });

  /** Creates an event as admin through the API and returns the response body. */
  async function createEvent(overrides: Record<string, unknown> = {}) {
    const res = await request(ctx.app)
      .post('/api/events')
      .set(AS_ADMIN)
      .send({ ...rockNight, ...overrides });
    expect(res.status).toBe(201);
    return res.body;
  }

  describe('authentication', () => {
    it('lets visitors browse without logging in: the list, a search and one event', async () => {
      const event = await createEvent();

      const list = await request(ctx.app).get('/api/events');
      const search = await request(ctx.app).get('/api/events/search').query({ q: event.name });
      const one = await request(ctx.app).get(`/api/events/${event.id}`);

      expect(list.status).toBe(200);
      expect(list.body.data.map((e: { id: string }) => e.id)).toContain(event.id);
      expect(search.body.data.map((e: { id: string }) => e.id)).toContain(event.id);
      expect(one.status).toBe(200);
      expect(one.body.name).toBe(event.name);
      expect((await request(ctx.app).get(`/api/events/${MISSING_ID}`)).status).toBe(404);
    });

    it.each([
      ['post', '/api/events'],
      ['put', `/api/events/${MISSING_ID}`],
      ['post', `/api/events/${MISSING_ID}/book`],
      ['delete', `/api/events/${MISSING_ID}`],
    ] as const)('%s %s responds 401 without logging in', async (method, path) => {
      const res = await request(ctx.app)[method](path);

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });
  });

  describe('POST /api/events (admin only)', () => {
    it('creates the event and returns it with a normalised code and major-unit price', async () => {
      const body = await createEvent();

      expect(body).toEqual({
        id: expect.any(String),
        code: 'ROCK-24',
        name: 'Rock Night',
        venue: 'Arena One',
        category: 'CONCERT',
        startsAt: '2030-06-01T19:30:00.000Z',
        price: 499.5,
        seatsAvailable: 200,
        timezone: 'Asia/Kolkata',
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
    });

    it('responds 403 for a regular user', async () => {
      const res = await request(ctx.app).post('/api/events').set(AS_USER).send(rockNight);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('responds 400 with field errors for an invalid event', async () => {
      const res = await request(ctx.app)
        .post('/api/events')
        .set(AS_ADMIN)
        .send({ ...rockNight, price: -1, seatsAvailable: 1.5 });

      expect(res.status).toBe(400);
      expect(res.body.error.details.fields.map((f: { field: string }) => f.field).sort()).toEqual([
        'price',
        'seatsAvailable',
      ]);
    });

    it('responds 400 for an event in the past', async () => {
      const res = await request(ctx.app)
        .post('/api/events')
        .set(AS_ADMIN)
        .send({ ...rockNight, startsAt: '2029-01-01T00:00:00Z' });

      expect(res.status).toBe(400);
      expect(res.body.error.details.fields[0].field).toBe('startsAt');
    });

    it('responds 409 EVENT_CODE_TAKEN for a duplicate code in any case (BR-1)', async () => {
      await createEvent();

      const res = await request(ctx.app)
        .post('/api/events')
        .set(AS_ADMIN)
        .send({ ...rockNight, code: 'ROCK-24' });

      expect(res.status).toBe(409);
      expect(res.body.error).toEqual({
        code: 'EVENT_CODE_TAKEN',
        message: 'Event code ROCK-24 is already in use',
      });
    });
  });

  describe('GET /api/events', () => {
    it('lists upcoming events, soonest first, with paging metadata', async () => {
      await createEvent({ code: 'LATER', startsAt: '2030-09-01T10:00:00Z' });
      await createEvent({ code: 'SOONER', startsAt: '2030-02-01T10:00:00Z' });

      const res = await request(ctx.app).get('/api/events').set(AS_USER);

      expect(res.status).toBe(200);
      expect(res.body.data.map((e: { code: string }) => e.code)).toEqual(['SOONER', 'LATER']);
      expect(res.body.meta).toEqual({ page: 1, pageSize: 20, total: 2, totalPages: 1 });
    });

    it('supports page and pageSize', async () => {
      await createEvent({ code: 'A-1', startsAt: '2030-02-01T10:00:00Z' });
      await createEvent({ code: 'B-2', startsAt: '2030-03-01T10:00:00Z' });

      const res = await request(ctx.app).get('/api/events?page=2&pageSize=1').set(AS_USER);

      expect(res.body.data.map((e: { code: string }) => e.code)).toEqual(['B-2']);
      expect(res.body.meta.totalPages).toBe(2);
    });
  });

  describe('GET /api/events/search', () => {
    beforeEach(async () => {
      await createEvent({ code: 'JAZZ', name: 'Jazz Evening', category: 'concert', price: 15 });
      await createEvent({
        code: 'CONF',
        name: 'Dev Conference',
        category: 'conference',
        price: 999,
      });
    });

    it('filters by name, category and price range', async () => {
      const res = await request(ctx.app)
        .get('/api/events/search')
        .query({ q: 'jazz', category: 'CONCERT', minPrice: '10', maxPrice: '20' })
        .set(AS_USER);

      expect(res.status).toBe(200);
      expect(res.body.data.map((e: { code: string }) => e.code)).toEqual(['JAZZ']);
    });

    it('responds 400 for an impossible range', async () => {
      const res = await request(ctx.app)
        .get('/api/events/search?minPrice=50&maxPrice=10')
        .set(AS_USER);

      expect(res.status).toBe(400);
      expect(res.body.error.details.fields[0].field).toBe('maxPrice');
    });
  });

  describe('GET /api/events/:id', () => {
    it('returns the event', async () => {
      const created = await createEvent();

      const res = await request(ctx.app).get(`/api/events/${created.id}`).set(AS_USER);

      expect(res.status).toBe(200);
      expect(res.body).toEqual(created);
    });

    it.each([MISSING_ID, 'not-a-uuid'])('responds 404 for %s', async (id) => {
      const res = await request(ctx.app).get(`/api/events/${id}`).set(AS_USER);

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });
  });

  describe('PUT /api/events/:id (admin only)', () => {
    it('updates only the fields sent', async () => {
      const created = await createEvent();

      const res = await request(ctx.app)
        .put(`/api/events/${created.id}`)
        .set(AS_ADMIN)
        .send({ name: 'Rock Night II', price: 550 });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ name: 'Rock Night II', price: 550, venue: 'Arena One' });
    });

    it('responds 403 for a regular user', async () => {
      const created = await createEvent();

      const res = await request(ctx.app)
        .put(`/api/events/${created.id}`)
        .set(AS_USER)
        .send({ name: 'hacked' });

      expect(res.status).toBe(403);
    });

    it('responds 400 for an empty update', async () => {
      const created = await createEvent();

      const res = await request(ctx.app).put(`/api/events/${created.id}`).set(AS_ADMIN).send({});

      expect(res.status).toBe(400);
    });

    it("responds 409 when taking another event's code (BR-1)", async () => {
      await createEvent({ code: 'TAKEN-1' });
      const other = await createEvent({ code: 'OTHER-1' });

      const res = await request(ctx.app)
        .put(`/api/events/${other.id}`)
        .set(AS_ADMIN)
        .send({ code: 'taken-1' });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('EVENT_CODE_TAKEN');
    });

    it('responds 404 for an unknown event', async () => {
      const res = await request(ctx.app)
        .put(`/api/events/${MISSING_ID}`)
        .set(AS_ADMIN)
        .send({ name: 'x' });

      expect(res.status).toBe(404);
    });
  });

  describe('DELETE /api/events/:id (admin only)', () => {
    it('responds 204 and the event is gone', async () => {
      const created = await createEvent();

      const res = await request(ctx.app).delete(`/api/events/${created.id}`).set(AS_ADMIN);

      expect(res.status).toBe(204);
      expect((await request(ctx.app).get(`/api/events/${created.id}`).set(AS_USER)).status).toBe(
        404,
      );
    });

    it('responds 403 for a regular user', async () => {
      const created = await createEvent();

      expect((await request(ctx.app).delete(`/api/events/${created.id}`).set(AS_USER)).status).toBe(
        403,
      );
    });

    it('responds 404 for an unknown event', async () => {
      expect(
        (await request(ctx.app).delete(`/api/events/${MISSING_ID}`).set(AS_ADMIN)).status,
      ).toBe(404);
    });
  });
});
