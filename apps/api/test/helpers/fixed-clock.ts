import type { Clock } from '../../src/shared/clock.js';

/** A Clock tests can control: starts at a fixed instant and only moves when told to. */
export class FixedClock implements Clock {
  private current: Date;

  constructor(start: Date) {
    this.current = new Date(start);
  }

  now(): Date {
    return new Date(this.current);
  }

  advanceBy({ minutes = 0, hours = 0 }: { minutes?: number; hours?: number }): void {
    this.current = new Date(this.current.getTime() + (hours * 60 + minutes) * 60_000);
  }
}
