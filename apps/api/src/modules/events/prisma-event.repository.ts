import { Prisma } from '../../generated/prisma/client.js';
import { isUniqueViolation, type Database } from '../../shared/db/prisma.js';
import { AppError } from '../../shared/errors/app-error.js';
import type {
  EventPatch,
  EventRepository,
  EventSearchCriteria,
  NewEvent,
} from './event.repository.js';
import type { EventRecord } from './event.types.js';

const eventFields = {
  id: true,
  code: true,
  name: true,
  venue: true,
  category: true,
  startsAt: true,
  priceMinor: true,
  seatsAvailable: true,
  timezone: true,
  createdAt: true,
  updatedAt: true,
} as const;

/** Prisma error for "the record to update was not found". */
const isNotFound = (err: unknown) =>
  typeof err === 'object' && err !== null && 'code' in err && err.code === 'P2025';

function codeTakenOr(err: unknown, code: string | undefined): never {
  if (isUniqueViolation(err)) {
    throw new AppError('EVENT_CODE_TAKEN', `Event code ${code} is already in use`);
  }
  throw err;
}

/** PostgreSQL-backed EventRepository; must pass test/contracts/event-repository.contract.ts. */
export class PrismaEventRepository implements EventRepository {
  constructor(private readonly db: Database) {}

  async create(data: NewEvent): Promise<EventRecord> {
    try {
      return await this.db.event.create({ data, select: eventFields });
    } catch (err) {
      return codeTakenOr(err, data.code);
    }
  }

  findById(id: string): Promise<EventRecord | null> {
    return this.db.event.findFirst({ where: { id, deletedAt: null }, select: eventFields });
  }

  findByCode(code: string): Promise<EventRecord | null> {
    return this.db.event.findUnique({ where: { code }, select: eventFields });
  }

  async update(id: string, patch: EventPatch): Promise<EventRecord | null> {
    try {
      return await this.db.event.update({
        where: { id, deletedAt: null },
        data: patch,
        select: eventFields,
      });
    } catch (err) {
      if (isNotFound(err)) return null;
      return codeTakenOr(err, patch.code);
    }
  }

  /**
   * Deletes the event and cancels its confirmed bookings atomically. The event row is
   * updated first, matching the lock order used by booking and cancellation.
   */
  softDelete(id: string, at: Date): Promise<boolean> {
    return this.db.$transaction(async (tx) => {
      const { count } = await tx.event.updateMany({
        where: { id, deletedAt: null },
        data: { deletedAt: at },
      });
      if (count === 0) return false;
      await tx.booking.updateMany({
        where: { eventId: id, status: 'CONFIRMED' },
        data: { status: 'CANCELLED', cancelledAt: at },
      });
      return true;
    });
  }

  async addSeats(id: string, seats: number): Promise<EventRecord | null> {
    try {
      return await this.db.event.update({
        where: { id, deletedAt: null },
        data: { seatsAvailable: { increment: seats } },
        select: eventFields,
      });
    } catch (err) {
      if (isNotFound(err)) return null;
      throw err;
    }
  }

  /**
   * Raw SQL so text filters are guaranteed literal: strpos() has no wildcards,
   * so a search for "%" or "_" matches only those characters.
   * Every value is a bound parameter (Prisma.sql), never string-concatenated.
   */
  async search(c: EventSearchCriteria): Promise<{ items: EventRecord[]; total: number }> {
    const conditions: Prisma.Sql[] = [
      Prisma.sql`deleted_at IS NULL`,
      Prisma.sql`starts_at > ${c.startsAfter}`,
    ];
    if (c.q !== undefined) conditions.push(Prisma.sql`strpos(lower(name), lower(${c.q})) > 0`);
    if (c.venue !== undefined) {
      conditions.push(Prisma.sql`strpos(lower(venue), lower(${c.venue})) > 0`);
    }
    if (c.category !== undefined) {
      conditions.push(Prisma.sql`category = ${c.category}::"EventCategory"`);
    }
    if (c.from !== undefined) conditions.push(Prisma.sql`starts_at >= ${c.from}`);
    if (c.to !== undefined) conditions.push(Prisma.sql`starts_at <= ${c.to}`);
    if (c.minPriceMinor !== undefined)
      conditions.push(Prisma.sql`price_minor >= ${c.minPriceMinor}`);
    if (c.maxPriceMinor !== undefined)
      conditions.push(Prisma.sql`price_minor <= ${c.maxPriceMinor}`);
    const where = Prisma.join(conditions, ' AND ');

    const [items, [count]] = await Promise.all([
      this.db.$queryRaw<EventRecord[]>`
        SELECT id::text AS id, code, name, venue, category::text AS category,
               starts_at AS "startsAt", price_minor AS "priceMinor",
               seats_available AS "seatsAvailable", timezone,
               created_at AS "createdAt", updated_at AS "updatedAt"
        FROM events
        WHERE ${where}
        ORDER BY starts_at ASC, id ASC
        LIMIT ${c.take} OFFSET ${c.skip}`,
      this.db.$queryRaw<{ total: number }[]>`
        SELECT count(*)::int AS total FROM events WHERE ${where}`,
    ]);

    return { items, total: count?.total ?? 0 };
  }
}
