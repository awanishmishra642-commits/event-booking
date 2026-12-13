/** Shapes returned by the Stubly API. Dates arrive as ISO strings. */

/** SUPPORT staff answer customers' support requests; an admin creates their accounts. */
export type Role = 'USER' | 'ADMIN' | 'SUPPORT';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  /** Has the user opened the confirmation link we emailed? */
  emailVerified: boolean;
  createdAt: string;
}

export interface AuthResponse {
  user: User;
  token: string;
}

export const EVENT_CATEGORIES = ['CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE', 'OTHER'] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export interface TicketEvent {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: string;
  price: number;
  seatsAvailable: number;
  /** IANA time zone of the venue, e.g. "Asia/Kolkata". */
  timezone: string;
  createdAt: string;
  updatedAt: string;
}

export interface Page<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export type BookingStatus = 'CONFIRMED' | 'CANCELLED';

export interface Booking {
  id: string;
  eventId: string;
  tickets: number;
  unitPrice: number;
  totalPrice: number;
  status: BookingStatus;
  bookedAt: string;
  cancelledAt: string | null;
}

export interface MyBooking extends Booking {
  event: Pick<TicketEvent, 'id' | 'code' | 'name' | 'venue' | 'category' | 'startsAt' | 'timezone'>;
  canCancel: boolean;
}

export type SupportRequestKind = 'BULK_BOOKING' | 'GENERAL';
/** OPEN → RESOLVED (support) → CLOSED (customer confirms), or back to OPEN (reopened). */
export type SupportRequestStatus = 'OPEN' | 'RESOLVED' | 'CLOSED';

export interface SupportMessage {
  id: string;
  body: string;
  fromStaff: boolean;
  author: Pick<User, 'id' | 'name'>;
  createdAt: string;
}

export interface SupportRequest {
  id: string;
  userId: string;
  kind: SupportRequestKind;
  eventId: string | null;
  tickets: number | null;
  /** Group bookings: the account (by email) the tickets are booked on. */
  contactEmail: string | null;
  /** The customer's opening message. */
  message: string;
  status: SupportRequestStatus;
  handledById: string | null;
  /** Set once support has booked a group request. */
  bookingId: string | null;
  createdAt: string;
  updatedAt: string;
  event: Pick<TicketEvent, 'id' | 'code' | 'name'> | null;
  user: Pick<User, 'id' | 'name' | 'email'>;
  messages: SupportMessage[];
}
