import { beforeEach, describe, expect, it } from 'vitest';
import { RatesService } from '../../src/modules/locale/rates.service.js';
import type { RateTable, RatesProvider } from '../../src/modules/locale/locale.types.js';
import { FixedClock } from '../helpers/fixed-clock.js';

const TABLE: RateTable = {
  base: 'INR',
  rates: { INR: 1, USD: 0.012, GBP: 0.0095 },
  updatedAt: '2030-01-01T00:00:00.000Z',
};

class FakeRatesProvider implements RatesProvider {
  calls = 0;
  fail = false;
  async latest(base: string) {
    this.calls += 1;
    if (this.fail) throw new Error('service down');
    return { ...TABLE, base };
  }
}

describe('RatesService', () => {
  let provider: FakeRatesProvider;
  let clock: FixedClock;
  let rates: RatesService;

  beforeEach(() => {
    provider = new FakeRatesProvider();
    clock = new FixedClock(new Date('2030-01-01T00:00:00Z'));
    rates = new RatesService(provider, clock);
  });

  it('returns rates from INR, the currency prices are stored in', async () => {
    await expect(rates.current()).resolves.toEqual(TABLE);
  });

  it('fetches at most every 6 hours', async () => {
    await rates.current();
    clock.advanceBy({ hours: 5 });
    await rates.current();
    expect(provider.calls).toBe(1);

    clock.advanceBy({ hours: 2 });
    await rates.current();
    expect(provider.calls).toBe(2);
  });

  it('keeps serving the last good rates when a refresh fails', async () => {
    await rates.current();
    clock.advanceBy({ hours: 7 });
    provider.fail = true;

    await expect(rates.current()).resolves.toEqual(TABLE);
  });

  it('falls back to INR only when no rates have ever loaded', async () => {
    provider.fail = true;

    await expect(rates.current()).resolves.toEqual({
      base: 'INR',
      rates: { INR: 1 },
      updatedAt: null,
    });
  });
});
