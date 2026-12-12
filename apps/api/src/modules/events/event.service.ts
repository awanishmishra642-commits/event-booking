import type { Clock } from '../../shared/clock.js';
import { AppError } from '../../shared/errors/app-error.js';
import { fromMinor, toMinor } from '../../shared/money.js';
import type { EventPatch, EventRepository } from './event.repository.js';
import type { AddSeatsInput } from '../bookings/booking.schemas.js';
import {
  DEFAULT_TIMEZONE,
  type CreateEventInput,
  type SearchEventsQuery,
  type UpdateEventInput,
} from './event.schemas.js';
import type { EventRecord, EventView } from './event.types.js';

export interface Page<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export function toEventView({ priceMinor, ...event }: EventRecord): EventView {
  return { ...event, price: fromMinor(priceMinor) };
}

const notFound = () => new AppError('NOT_FOUND', 'Event not found');
const codeTaken = (code: string) =>
  new AppError('EVENT_CODE_TAKEN', `Event code ${code} is already in use`);

/** Event management and discovery rules. Admin checks happen in the routes. */
export class EventService {
  constructor(
    private readonly events: EventRepository,
    private readonly clock: Clock,
  ) {}

  async create({ price, ...input }: CreateEventInput): Promise<EventView> {
    this.assertInFuture(input.startsAt);
    // Friendly early check; the unique index in the repository is the real guarantee.
    if (await this.events.findByCode(input.code)) throw codeTaken(input.code);

    return toEventView(
      await this.events.create({
        ...input,
        timezone: input.timezone ?? DEFAULT_TIMEZONE,
        priceMinor: toMinor(price),
      }),
    );
  }

  async getById(id: string): Promise<EventView> {
    const event = await this.events.findById(id);
    if (!event) throw notFound();
    return toEventView(event);
  }

  async update(id: string, { price, ...input }: UpdateEventInput): Promise<EventView> {
    const current = await this.events.findById(id);
    if (!current) throw notFound();
    if (input.startsAt) this.assertInFuture(input.startsAt);
    if (input.code && input.code !== current.code && (await this.events.findByCode(input.code))) {
      throw codeTaken(input.code);
    }

    const patch: EventPatch = { ...input };
    if (price !== undefined) patch.priceMinor = toMinor(price);

    const updated = await this.events.update(id, patch);
    if (!updated) throw notFound(); // deleted between the read and the write
    return toEventView(updated);
  }

  async delete(id: string): Promise<void> {
    if (!(await this.events.softDelete(id, this.clock.now()))) throw notFound();
  }

  /** Admin restocking: atomically adds seats to a live event. */
  async addSeats(id: string, { seats }: AddSeatsInput): Promise<EventView> {
    const event = await this.events.addSeats(id, seats);
    if (!event) throw notFound();
    return toEventView(event);
  }

  /** Upcoming events only. Also serves GET /api/events (a search with no filters). */
  async search(query: SearchEventsQuery): Promise<Page<EventView>> {
    const { page, pageSize, minPrice, maxPrice, ...filters } = query;
    const { items, total } = await this.events.search({
      ...filters,
      startsAfter: this.clock.now(),
      minPriceMinor: minPrice === undefined ? undefined : toMinor(minPrice),
      maxPriceMinor: maxPrice === undefined ? undefined : toMinor(maxPrice),
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    return {
      data: items.map(toEventView),
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  private assertInFuture(startsAt: Date): void {
    if (startsAt <= this.clock.now()) {
      throw new AppError('VALIDATION_ERROR', 'Request validation failed', {
        fields: [{ field: 'startsAt', message: 'Event must start in the future' }],
      });
    }
  }
}
