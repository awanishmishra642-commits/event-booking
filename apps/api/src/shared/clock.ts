/**
 * Source of "now". Injected wherever time matters (token expiry, "event already started",
 * cancellation deadlines) so tests can control time instead of racing the real clock.
 */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };
