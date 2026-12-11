import { describe, expect, it } from 'vitest';
import { fromMinor, hasAtMostTwoDecimals, toMinor } from '../../src/shared/money.js';

describe('money', () => {
  it.each([
    [0, 0],
    [1, 100],
    [499.5, 49950],
    [19.99, 1999], // 19.99 * 100 is 1998.9999999999998 in floating point
    [0.07, 7],
    [1_000_000, 100_000_000],
  ])('toMinor(%s) is %s', (major, minor) => {
    expect(toMinor(major)).toBe(minor);
  });

  it.each([
    [1999, 19.99],
    [0, 0],
    [49950, 499.5],
  ])('fromMinor(%s) is %s', (minor, major) => {
    expect(fromMinor(minor)).toBe(major);
  });

  it.each([1.005, 0.001, Number.NaN, Number.POSITIVE_INFINITY, -1])(
    'toMinor rejects %s (not a non-negative amount with at most 2 decimals)',
    (bad) => {
      expect(() => toMinor(bad)).toThrow();
    },
  );

  it('hasAtMostTwoDecimals tells valid prices from invalid ones', () => {
    expect(hasAtMostTwoDecimals(19.99)).toBe(true);
    expect(hasAtMostTwoDecimals(20)).toBe(true);
    expect(hasAtMostTwoDecimals(19.999)).toBe(false);
  });
});
