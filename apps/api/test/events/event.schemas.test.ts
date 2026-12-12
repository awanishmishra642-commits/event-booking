import { describe, expect, it } from 'vitest';
import {
  createEventSchema,
  searchEventsSchema,
  updateEventSchema,
} from '../../src/modules/events/event.schemas.js';

const valid = {
  code: ' rock-24 ',
  name: '  Rock Night  ',
  venue: 'Arena One',
  category: 'concert',
  startsAt: '2030-06-01T19:30:00+05:30',
  price: 499.5,
  seatsAvailable: 200,
};

/** Field names that failed validation, for readable assertions. */
function failedFields(result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) {
  return result.error?.issues.map((i) => i.path.join('.')) ?? [];
}

describe('createEventSchema', () => {
  it('normalises a valid event: code upper-cased, text trimmed, category upper-cased, date parsed', () => {
    const parsed = createEventSchema.parse(valid);

    expect(parsed).toEqual({
      code: 'ROCK-24',
      name: 'Rock Night',
      venue: 'Arena One',
      category: 'CONCERT',
      startsAt: new Date('2030-06-01T14:00:00Z'),
      price: 499.5,
      seatsAvailable: 200,
      timezone: 'Asia/Kolkata',
    });
  });

  it("stores the venue's time zone (IANA name), defaulting to India", () => {
    expect(createEventSchema.parse({ ...valid, timezone: 'Europe/London' }).timezone).toBe(
      'Europe/London',
    );
    expect(updateEventSchema.parse({ timezone: 'America/New_York' })).toEqual({
      timezone: 'America/New_York',
    });
  });

  it.each([
    ['unknown time zone', { timezone: 'Mars/Olympus' }, 'timezone'],
    ['code too short', { code: 'AB' }, 'code'],
    ['code with spaces', { code: 'ROCK 24' }, 'code'],
    ['code too long', { code: 'X'.repeat(21) }, 'code'],
    ['blank name', { name: '  ' }, 'name'],
    ['blank venue', { venue: '' }, 'venue'],
    ['unknown category', { category: 'circus' }, 'category'],
    ['date without timezone', { startsAt: '2030-06-01T19:30:00' }, 'startsAt'],
    ['not a date', { startsAt: 'next friday' }, 'startsAt'],
    ['negative price', { price: -1 }, 'price'],
    ['price with 3 decimals', { price: 10.005 }, 'price'],
    ['price as a string', { price: '499' }, 'price'],
    ['negative seats', { seatsAvailable: -5 }, 'seatsAvailable'],
    ['fractional seats', { seatsAvailable: 2.5 }, 'seatsAvailable'],
  ])('rejects %s', (_case, patch, field) => {
    expect(failedFields(createEventSchema.safeParse({ ...valid, ...patch }))).toContain(field);
  });

  it('accepts a free event with zero seats left', () => {
    expect(createEventSchema.safeParse({ ...valid, price: 0, seatsAvailable: 0 }).success).toBe(
      true,
    );
  });

  it('requires every field', () => {
    expect(failedFields(createEventSchema.safeParse({})).sort()).toEqual(
      ['category', 'code', 'name', 'price', 'seatsAvailable', 'startsAt', 'venue'].sort(),
    );
  });
});

describe('updateEventSchema', () => {
  it('accepts a partial update and normalises it', () => {
    expect(updateEventSchema.parse({ code: 'jazz-1', price: 10 })).toEqual({
      code: 'JAZZ-1',
      price: 10,
    });
  });

  it('rejects an empty update', () => {
    expect(updateEventSchema.safeParse({}).success).toBe(false);
  });

  it('still validates the fields that are sent', () => {
    expect(failedFields(updateEventSchema.safeParse({ seatsAvailable: -1 }))).toContain(
      'seatsAvailable',
    );
  });
});

describe('searchEventsSchema', () => {
  it('applies paging defaults when no query is given', () => {
    expect(searchEventsSchema.parse({})).toEqual({ page: 1, pageSize: 20 });
  });

  it('coerces query-string values and treats empty strings as "not set"', () => {
    const parsed = searchEventsSchema.parse({
      q: ' rock ',
      venue: '',
      category: 'sports',
      from: '2030-01-01T00:00:00Z',
      to: '2030-12-31T23:59:59Z',
      minPrice: '100',
      maxPrice: '999.99',
      page: '2',
      pageSize: '50',
    });

    expect(parsed).toEqual({
      q: 'rock',
      category: 'SPORTS',
      from: new Date('2030-01-01T00:00:00Z'),
      to: new Date('2030-12-31T23:59:59Z'),
      minPrice: 100,
      maxPrice: 999.99,
      page: 2,
      pageSize: 50,
    });
  });

  it.each([
    ['from after to', { from: '2030-02-01T00:00:00Z', to: '2030-01-01T00:00:00Z' }, 'to'],
    ['minPrice above maxPrice', { minPrice: '500', maxPrice: '100' }, 'maxPrice'],
    ['negative minPrice', { minPrice: '-1' }, 'minPrice'],
    ['page 0', { page: '0' }, 'page'],
    ['pageSize over 100', { pageSize: '101' }, 'pageSize'],
    ['non-numeric price', { maxPrice: 'cheap' }, 'maxPrice'],
  ])('rejects %s', (_case, query, field) => {
    expect(failedFields(searchEventsSchema.safeParse(query))).toContain(field);
  });
});
