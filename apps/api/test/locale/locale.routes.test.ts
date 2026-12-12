import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { GeoService } from '../../src/modules/locale/geo.service.js';
import { RatesService } from '../../src/modules/locale/rates.service.js';
import { FixedClock } from '../helpers/fixed-clock.js';
import { buildTestApp, TEST_NOW } from '../helpers/test-app.js';

const clock = new FixedClock(TEST_NOW);

describe('GET /api/locale', () => {
  it("returns the visitor's country, time zone and currency, without needing a login", async () => {
    const geoService = new GeoService(
      { lookup: async () => ({ country: 'GB', timeZone: 'Europe/London', currency: 'GBP' }) },
      clock,
    );
    // Behind Railway's proxy the client IP comes from X-Forwarded-For.
    const { app } = buildTestApp({ geoService, trustProxy: true });

    const res = await request(app).get('/api/locale').set('X-Forwarded-For', '81.2.69.142');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ country: 'GB', timeZone: 'Europe/London', currency: 'GBP' });
    // Per-visitor answer: browsers may cache it, shared caches must not.
    expect(res.headers['cache-control']).toBe('private, max-age=3600');
  });

  it('answers with nulls when the location is unknown (e.g. local development)', async () => {
    const { app } = buildTestApp();

    const res = await request(app).get('/api/locale');

    expect(res.body).toEqual({ country: null, timeZone: null, currency: null });
  });
});

describe('GET /api/rates', () => {
  it('returns exchange rates from INR, cacheable for an hour', async () => {
    const ratesService = new RatesService(
      {
        latest: async (base) => ({
          base,
          rates: { INR: 1, USD: 0.012 },
          updatedAt: '2030-01-01T00:00:00.000Z',
        }),
      },
      clock,
    );
    const { app } = buildTestApp({ ratesService });

    const res = await request(app).get('/api/rates');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      base: 'INR',
      rates: { INR: 1, USD: 0.012 },
      updatedAt: '2030-01-01T00:00:00.000Z',
    });
    expect(res.headers['cache-control']).toBe('public, max-age=3600');
  });
});
