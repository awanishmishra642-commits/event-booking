export const EVENT_CATEGORIES = ['CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE', 'OTHER'] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

/** An event as stored. Money is in minor units; soft-deleted events have `deletedAt`. */
export interface EventRecord {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  priceMinor: number;
  seatsAvailable: number;
  /** IANA time zone of the venue, e.g. "Asia/Kolkata". */
  timezone: string;
  createdAt: Date;
  updatedAt: Date;
}

/** The event as the API returns it: price in major units. */
export interface EventView {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  price: number;
  seatsAvailable: number;
  /** IANA time zone of the venue, e.g. "Asia/Kolkata". */
  timezone: string;
  createdAt: Date;
  updatedAt: Date;
}
