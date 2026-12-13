import type { Window } from '../../shared/paging.js';
export type SupportRequestKind = 'BULK_BOOKING' | 'GENERAL';
/** OPEN → RESOLVED (support) → CLOSED (customer confirms) or back to OPEN (customer reopens). */
export type SupportRequestStatus = 'OPEN' | 'RESOLVED' | 'CLOSED';

export interface SupportRequestRecord {
  id: string;
  userId: string;
  kind: SupportRequestKind;
  eventId: string | null;
  tickets: number | null;
  /** Bulk bookings: the account (by email) to book the tickets on. */
  contactEmail: string | null;
  /** The customer's opening message. */
  message: string;
  status: SupportRequestStatus;
  handledById: string | null;
  /** The booking support made for a bulk request. */
  bookingId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SupportMessage {
  id: string;
  body: string;
  fromStaff: boolean;
  author: { id: string; name: string };
  createdAt: Date;
}

/** A request with what the screens need: its event, its author and the conversation. */
export interface SupportRequestWithDetails extends SupportRequestRecord {
  event: { id: string; code: string; name: string } | null;
  user: { id: string; name: string; email: string };
  messages: SupportMessage[];
}

export interface NewSupportRequest {
  userId: string;
  kind: SupportRequestKind;
  eventId: string | null;
  tickets: number | null;
  contactEmail: string | null;
  message: string;
  now: Date;
}

export interface NewSupportMessage {
  requestId: string;
  authorId: string;
  fromStaff: boolean;
  body: string;
  now: Date;
}

export interface SupportRequestUpdate {
  status?: SupportRequestStatus;
  /** Only change a request that is in one of these statuses (compare-and-set). */
  from?: SupportRequestStatus[];
  handledById?: string;
  bookingId?: string;
  now: Date;
}

/** Persistence port for support requests. Pinned down by the repository contract tests. */
export interface SupportRequestRepository {
  create(data: NewSupportRequest): Promise<SupportRequestRecord>;
  findById(id: string): Promise<SupportRequestRecord | null>;
  findDetailById(id: string): Promise<SupportRequestWithDetails | null>;
  /** A customer's own requests, newest first. */
  /** Newest first; all of them unless a window is given. */
  listForUser(userId: string, window?: Window): Promise<SupportRequestWithDetails[]>;
  countForUser(userId: string): Promise<number>;
  /** The staff inbox, oldest first so nothing waits forever. */
  list(
    filter: { status?: SupportRequestStatus } & Partial<Window>,
  ): Promise<SupportRequestWithDetails[]>;
  count(filter: { status?: SupportRequestStatus }): Promise<number>;
  /** Adds to the conversation and bumps updatedAt. Null when the request does not exist. */
  addMessage(message: NewSupportMessage): Promise<SupportMessage | null>;
  /** Null when the request does not exist, or is not in one of `from`. Atomic. */
  update(id: string, change: SupportRequestUpdate): Promise<SupportRequestRecord | null>;
}
