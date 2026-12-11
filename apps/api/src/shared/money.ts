/**
 * Money helpers. Amounts are stored and calculated as integer minor units
 * (paise/cents) so that totals never suffer floating-point drift; the API
 * speaks major units (e.g. 499.5) with at most two decimals.
 */

/** Tolerates the tiny float error in e.g. 19.99 * 100 = 1998.9999999999998. */
const EPSILON = 1e-6;

export function hasAtMostTwoDecimals(amount: number): boolean {
  const scaled = amount * 100;
  return Math.abs(scaled - Math.round(scaled)) < EPSILON;
}

/** 19.99 -> 1999. Throws for negative, non-finite, or more-than-2-decimal amounts. */
export function toMinor(amount: number): number {
  if (!Number.isFinite(amount) || amount < 0 || !hasAtMostTwoDecimals(amount)) {
    throw new RangeError(`Invalid money amount: ${amount}`);
  }
  return Math.round(amount * 100);
}

/** 1999 -> 19.99 */
export function fromMinor(minor: number): number {
  return minor / 100;
}
