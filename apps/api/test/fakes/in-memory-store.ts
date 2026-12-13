import type { BookingRecord } from '../../src/modules/bookings/booking.types.js';
import type { EventRecord } from '../../src/modules/events/event.types.js';
import type { SupportRequestRecord } from '../../src/modules/support/support.repository.js';

export type StoredEvent = EventRecord & { deletedAt: Date | null };
export type StoredBooking = BookingRecord & { idempotencyKey: string | null };
/** Just what other fakes need to show about a person. */
export interface StoredUser {
  id: string;
  name: string;
  email: string;
}

/**
 * The shared "tables" behind the in-memory fakes. Repositories that must see each other's
 * changes (booking decrements an event's seats; deleting an event cancels its bookings)
 * are built on the same store, the way the Prisma repositories share one database.
 */
export class InMemoryStore {
  readonly events: StoredEvent[] = [];
  readonly bookings: StoredBooking[] = [];
  readonly users: StoredUser[] = [];
  readonly supportRequests: SupportRequestRecord[] = [];
}
