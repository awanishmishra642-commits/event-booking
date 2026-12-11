import { randomUUID } from 'node:crypto';
import type {
  EventPatch,
  EventRepository,
  EventSearchCriteria,
  NewEvent,
} from '../../src/modules/events/event.repository.js';
import type { EventRecord } from '../../src/modules/events/event.types.js';
import { AppError } from '../../src/shared/errors/app-error.js';
import { InMemoryStore, type StoredEvent as Stored } from './in-memory-store.js';

const includesIgnoringCase = (text: string, part: string) =>
  text.toLowerCase().includes(part.toLowerCase());

/** In-memory EventRepository for unit tests; verified by the same contract as the Prisma one. */
export class InMemoryEventRepository implements EventRepository {
  constructor(private readonly store = new InMemoryStore()) {}

  private get events(): Stored[] {
    return this.store.events;
  }

  async create(data: NewEvent): Promise<EventRecord> {
    this.assertCodeFree(data.code);
    const now = new Date();
    const event: Stored = {
      ...data,
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    this.events.push(event);
    return strip(event);
  }

  async findById(id: string): Promise<EventRecord | null> {
    const event = this.live(id);
    return event ? strip(event) : null;
  }

  async findByCode(code: string): Promise<EventRecord | null> {
    const event = this.events.find((e) => e.code === code);
    return event ? strip(event) : null;
  }

  async update(id: string, patch: EventPatch): Promise<EventRecord | null> {
    const event = this.live(id);
    if (!event) return null;
    if (patch.code !== undefined && patch.code !== event.code) this.assertCodeFree(patch.code);
    Object.assign(event, patch, { updatedAt: new Date() });
    return strip(event);
  }

  async softDelete(id: string, at: Date): Promise<boolean> {
    const event = this.live(id);
    if (!event) return false;
    event.deletedAt = at;
    for (const booking of this.store.bookings) {
      if (booking.eventId === id && booking.status === 'CONFIRMED') {
        booking.status = 'CANCELLED';
        booking.cancelledAt = at;
      }
    }
    return true;
  }

  async addSeats(id: string, seats: number): Promise<EventRecord | null> {
    const event = this.live(id);
    if (!event) return null;
    event.seatsAvailable += seats;
    event.updatedAt = new Date();
    return strip(event);
  }

  async search(c: EventSearchCriteria): Promise<{ items: EventRecord[]; total: number }> {
    const matches = this.events
      .filter((e) => e.deletedAt === null && e.startsAt > c.startsAfter)
      .filter((e) => c.q === undefined || includesIgnoringCase(e.name, c.q))
      .filter((e) => c.venue === undefined || includesIgnoringCase(e.venue, c.venue))
      .filter((e) => c.category === undefined || e.category === c.category)
      .filter((e) => c.from === undefined || e.startsAt >= c.from)
      .filter((e) => c.to === undefined || e.startsAt <= c.to)
      .filter((e) => c.minPriceMinor === undefined || e.priceMinor >= c.minPriceMinor)
      .filter((e) => c.maxPriceMinor === undefined || e.priceMinor <= c.maxPriceMinor)
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime() || a.id.localeCompare(b.id));

    return { items: matches.slice(c.skip, c.skip + c.take).map(strip), total: matches.length };
  }

  private live(id: string): Stored | undefined {
    return this.events.find((e) => e.id === id && e.deletedAt === null);
  }

  private assertCodeFree(code: string): void {
    if (this.events.some((e) => e.code === code)) {
      throw new AppError('EVENT_CODE_TAKEN', `Event code ${code} is already in use`);
    }
  }
}

function strip({ deletedAt: _deleted, ...event }: Stored): EventRecord {
  return { ...event };
}
