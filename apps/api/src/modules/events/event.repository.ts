import type { EventCategory, EventRecord } from './event.types.js';

export type NewEvent = Omit<EventRecord, 'id' | 'createdAt' | 'updatedAt'>;
export type EventPatch = Partial<NewEvent>;

/** Filters for listing/searching. All present filters are combined with AND. */
export interface EventSearchCriteria {
  /** Only events starting strictly after this instant (i.e. upcoming). */
  startsAfter: Date;
  /** Case-insensitive substring of the name, matched literally. */
  q?: string;
  /** Case-insensitive substring of the venue, matched literally. */
  venue?: string;
  category?: EventCategory;
  /** Inclusive start-time range. */
  from?: Date;
  to?: Date;
  /** Inclusive price range, in minor units. */
  minPriceMinor?: number;
  maxPriceMinor?: number;
  skip: number;
  take: number;
}

/**
 * Persistence port for events. Soft-deleted events are invisible to every method
 * except findByCode: their code stays reserved. Results are ordered by startsAt, then id.
 * Behaviour is pinned down by test/contracts/event-repository.contract.ts.
 */
export interface EventRepository {
  /** Rejects a duplicate code with AppError('EVENT_CODE_TAKEN'). */
  create(data: NewEvent): Promise<EventRecord>;
  findById(id: string): Promise<EventRecord | null>;
  /** Includes soft-deleted events, because their codes remain taken. */
  findByCode(code: string): Promise<EventRecord | null>;
  /** Returns null if the event does not exist; rejects a code clash with EVENT_CODE_TAKEN. */
  update(id: string, patch: EventPatch): Promise<EventRecord | null>;
  /**
   * Returns false if the event does not exist or is already deleted.
   * Also cancels the event's confirmed bookings, in the same transaction.
   */
  softDelete(id: string, at: Date): Promise<boolean>;
  /** Atomically increases seatsAvailable; null if the event does not exist. */
  addSeats(id: string, seats: number): Promise<EventRecord | null>;
  search(criteria: EventSearchCriteria): Promise<{ items: EventRecord[]; total: number }>;
}
