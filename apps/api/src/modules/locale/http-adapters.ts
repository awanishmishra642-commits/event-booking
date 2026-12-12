import type { GeoLookup, RateTable, RatesProvider, ViewerLocale } from './locale.types.js';

interface HttpOptions {
  fetch?: typeof globalThis.fetch;
  /** Give up after this long: a slow third party must not slow the page down. */
  timeoutMs?: number;
}

async function getJson(fetchImpl: typeof fetch, url: string, timeoutMs: number): Promise<unknown> {
  const res = await fetchImpl(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'stubly-event-booking' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`${url} responded ${res.status}`);
  return res.json();
}

/**
 * IP geolocation via ipapi.co (free tier, no key). Only the visitor's public IP is sent.
 * https://ipapi.co/api/
 */
export class IpapiGeoLookup implements GeoLookup {
  private readonly fetch: typeof globalThis.fetch;
  private readonly timeoutMs: number;

  constructor({ fetch = globalThis.fetch, timeoutMs = 2000 }: HttpOptions = {}) {
    this.fetch = fetch;
    this.timeoutMs = timeoutMs;
  }

  async lookup(ip: string): Promise<ViewerLocale | null> {
    const body = (await getJson(
      this.fetch,
      `https://ipapi.co/${encodeURIComponent(ip)}/json/`,
      this.timeoutMs,
    )) as { error?: boolean; country_code?: string; timezone?: string; currency?: string };
    if (body.error) return null;
    return {
      country: body.country_code ?? null,
      timeZone: body.timezone ?? null,
      currency: body.currency ?? null,
    };
  }
}

/**
 * Daily exchange rates from open.er-api.com (free, no key; attribution in the UI).
 * https://www.exchangerate-api.com/docs/free
 */
export class OpenErApiRates implements RatesProvider {
  private readonly fetch: typeof globalThis.fetch;
  private readonly timeoutMs: number;

  constructor({ fetch = globalThis.fetch, timeoutMs = 5000 }: HttpOptions = {}) {
    this.fetch = fetch;
    this.timeoutMs = timeoutMs;
  }

  async latest(base: string): Promise<RateTable> {
    const body = (await getJson(
      this.fetch,
      `https://open.er-api.com/v6/latest/${encodeURIComponent(base)}`,
      this.timeoutMs,
    )) as {
      result?: string;
      'error-type'?: string;
      base_code?: string;
      time_last_update_unix?: number;
      rates?: Record<string, number>;
    };
    if (body.result !== 'success' || !body.rates) {
      throw new Error(`Exchange rates unavailable: ${body['error-type'] ?? 'unknown error'}`);
    }
    return {
      base: body.base_code ?? base,
      rates: body.rates,
      updatedAt: body.time_last_update_unix
        ? new Date(body.time_last_update_unix * 1000).toISOString()
        : null,
    };
  }
}
