import { beforeEach, describe, expect, it } from 'vitest';
import { GeoService } from '../../src/modules/locale/geo.service.js';
import type { GeoLookup, ViewerLocale } from '../../src/modules/locale/locale.types.js';
import { FixedClock } from '../helpers/fixed-clock.js';

const LONDON: ViewerLocale = { country: 'GB', timeZone: 'Europe/London', currency: 'GBP' };
const UNKNOWN: ViewerLocale = { country: null, timeZone: null, currency: null };

/** Records every IP it is asked about; answers from a table or fails on demand. */
class FakeGeoLookup implements GeoLookup {
  calls: string[] = [];
  fail = false;
  constructor(private readonly answers: Record<string, ViewerLocale> = {}) {}
  async lookup(ip: string) {
    this.calls.push(ip);
    if (this.fail) throw new Error('service down');
    return this.answers[ip] ?? null;
  }
}

describe('GeoService', () => {
  let lookup: FakeGeoLookup;
  let clock: FixedClock;
  let geo: GeoService;

  beforeEach(() => {
    lookup = new FakeGeoLookup({ '81.2.69.142': LONDON });
    clock = new FixedClock(new Date('2030-01-01T00:00:00Z'));
    geo = new GeoService(lookup, clock);
  });

  it('locates a public IP through the lookup service', async () => {
    await expect(geo.locate('81.2.69.142')).resolves.toEqual(LONDON);
  });

  it('accepts IPv4 addresses written in IPv6 form, as Node reports them', async () => {
    await expect(geo.locate('::ffff:81.2.69.142')).resolves.toEqual(LONDON);
    expect(lookup.calls).toEqual(['81.2.69.142']);
  });

  it.each(['127.0.0.1', '::1', '10.1.2.3', '192.168.0.5', '172.20.0.1', '::ffff:127.0.0.1', ''])(
    'never sends a private or local address (%s) to the service',
    async (ip) => {
      await expect(geo.locate(ip)).resolves.toEqual(UNKNOWN);
      expect(lookup.calls).toEqual([]);
    },
  );

  it('caches each IP for a day, so one visitor costs one lookup', async () => {
    await geo.locate('81.2.69.142');
    clock.advanceBy({ hours: 23 });
    await geo.locate('81.2.69.142');
    expect(lookup.calls).toHaveLength(1);

    clock.advanceBy({ hours: 2 });
    await geo.locate('81.2.69.142');
    expect(lookup.calls).toHaveLength(2);
  });

  it('answers "unknown" instead of failing when the service is down', async () => {
    lookup.fail = true;

    await expect(geo.locate('81.2.69.142')).resolves.toEqual(UNKNOWN);
  });
});
