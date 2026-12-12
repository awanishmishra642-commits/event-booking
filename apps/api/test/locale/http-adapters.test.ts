import { describe, expect, it } from 'vitest';
import { IpapiGeoLookup, OpenErApiRates } from '../../src/modules/locale/http-adapters.js';

/** A fetch stand-in: records URLs and replies with the given status and JSON body. */
function fakeFetch(status: number, body: unknown) {
  const urls: string[] = [];
  const fetch = async (url: string | URL | Request) => {
    urls.push(String(url));
    return new Response(JSON.stringify(body), { status });
  };
  return { fetch: fetch as typeof globalThis.fetch, urls };
}

describe('IpapiGeoLookup (ipapi.co)', () => {
  it('maps country, time zone and currency', async () => {
    const { fetch, urls } = fakeFetch(200, {
      ip: '81.2.69.142',
      country_code: 'GB',
      timezone: 'Europe/London',
      currency: 'GBP',
    });

    await expect(new IpapiGeoLookup({ fetch }).lookup('81.2.69.142')).resolves.toEqual({
      country: 'GB',
      timeZone: 'Europe/London',
      currency: 'GBP',
    });
    expect(urls).toEqual(['https://ipapi.co/81.2.69.142/json/']);
  });

  it('returns null for addresses the service cannot place', async () => {
    const { fetch } = fakeFetch(200, { ip: '0.0.0.1', error: true, reason: 'Reserved IP Address' });

    await expect(new IpapiGeoLookup({ fetch }).lookup('0.0.0.1')).resolves.toBeNull();
  });

  it('throws on an HTTP error (e.g. rate limited), so callers can fall back', async () => {
    const { fetch } = fakeFetch(429, { error: true });

    await expect(new IpapiGeoLookup({ fetch }).lookup('81.2.69.142')).rejects.toThrow(/429/);
  });
});

describe('OpenErApiRates (open.er-api.com)', () => {
  it('maps the latest rates for a base currency', async () => {
    const { fetch, urls } = fakeFetch(200, {
      result: 'success',
      base_code: 'INR',
      time_last_update_unix: 1_893_456_000,
      rates: { INR: 1, USD: 0.012 },
    });

    await expect(new OpenErApiRates({ fetch }).latest('INR')).resolves.toEqual({
      base: 'INR',
      rates: { INR: 1, USD: 0.012 },
      updatedAt: '2030-01-01T00:00:00.000Z',
    });
    expect(urls).toEqual(['https://open.er-api.com/v6/latest/INR']);
  });

  it('throws when the service reports an error', async () => {
    const { fetch } = fakeFetch(200, { result: 'error', 'error-type': 'unsupported-code' });

    await expect(new OpenErApiRates({ fetch }).latest('INR')).rejects.toThrow(/unsupported-code/);
  });
});
