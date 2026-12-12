import type { EventCategory } from '../events/event.types.js';

export const BOOKING_STATUSES = ['CONFIRMED', 'CANCELLED'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** A booking as stored (BR-4). Money is in minor units; the unit price is a snapshot. */
export interface BookingRecord {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  unitPriceMinor: number;
  totalPriceMinor: number;
  status: BookingStatus;
  bookedAt: Date;
  cancelledAt: Date | null;
  /** The staff member who booked on the customer's behalf; null for self-service bookings. */
  bookedById: string | null;
}

/** What "My Bookings" shows about the event, even after the event is deleted. */
export interface BookingEventSummary {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  timezone: string;
}

export interface BookingWithEvent extends BookingRecord {
  event: BookingEventSummary;
}
