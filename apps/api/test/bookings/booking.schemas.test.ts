import { describe, expect, it } from 'vitest';
import {
  addSeatsSchema,
  bookTicketsSchema,
  idempotencyKeySchema,
} from '../../src/modules/bookings/booking.schemas.js';

describe('bookTicketsSchema (BR-2: whole number, at least 1)', () => {
  it.each([1, 2, 500])('accepts %s tickets', (tickets) => {
    expect(bookTicketsSchema.parse({ tickets })).toEqual({ tickets });
  });

  it.each([
    ['zero', 0],
    ['negative', -1],
    ['fractional', 2.5],
    ['a numeric string', '2'],
    ['null', null],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['missing', undefined],
  ])('rejects %s', (_case, tickets) => {
    const result = bookTicketsSchema.safeParse({ tickets });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['tickets']);
  });

  it('explains the rule in the error message', () => {
    expect(bookTicketsSchema.safeParse({ tickets: 0 }).error?.issues[0]?.message).toBe(
      'Book at least 1 ticket',
    );
    expect(bookTicketsSchema.safeParse({ tickets: 1.5 }).error?.issues[0]?.message).toBe(
      'Tickets must be a whole number',
    );
  });
});

describe('addSeatsSchema', () => {
  it('accepts a positive whole number of seats', () => {
    expect(addSeatsSchema.parse({ seats: 50 })).toEqual({ seats: 50 });
  });

  it.each([0, -5, 1.5, '50', null])('rejects %s', (seats) => {
    expect(addSeatsSchema.safeParse({ seats }).success).toBe(false);
  });
});

describe('idempotencyKeySchema', () => {
  it('is optional', () => {
    expect(idempotencyKeySchema.parse(undefined)).toBeUndefined();
  });

  it('accepts a UUID or other short token', () => {
    expect(idempotencyKeySchema.parse('7d0f3c1e-8a7b-4f6e-9c2d-1b2a3c4d5e6f')).toBe(
      '7d0f3c1e-8a7b-4f6e-9c2d-1b2a3c4d5e6f',
    );
  });

  it.each(['', 'has spaces', 'x'.repeat(101), 'semi;colon'])('rejects %j', (key) => {
    expect(idempotencyKeySchema.safeParse(key).success).toBe(false);
  });
});
