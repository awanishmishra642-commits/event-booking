export type SupportRequestKind = 'BULK_BOOKING' | 'GENERAL';
export type SupportRequestStatus = 'OPEN' | 'RESOLVED';

export interface SupportRequestRecord {
  id: string;
  userId: string;
  kind: SupportRequestKind;
  eventId: string | null;
  tickets: number | null;
  message: string;
  status: SupportRequestStatus;
  /** The staff reply the customer sees. */
  response: string | null;
  handledById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** A request with what the screens need about its event and its author. */
export interface SupportRequestWithDetails extends SupportRequestRecord {
  event: { id: string; code: string; name: string } | null;
  user: { id: string; name: string; email: string };
}

export interface NewSupportRequest {
  userId: string;
  kind: SupportRequestKind;
  eventId: string | null;
  tickets: number | null;
  message: string;
  now: Date;
}

export interface SupportRequestUpdate {
  status?: SupportRequestStatus;
  response?: string;
  handledById: string;
  now: Date;
}

/** Persistence port for support requests. Pinned down by the repository contract tests. */
export interface SupportRequestRepository {
  create(data: NewSupportRequest): Promise<SupportRequestRecord>;
  findById(id: string): Promise<SupportRequestRecord | null>;
  /** A customer's own requests, newest first. */
  listForUser(userId: string): Promise<SupportRequestWithDetails[]>;
  /** The staff inbox, oldest first so nothing waits forever. */
  list(filter: { status?: SupportRequestStatus }): Promise<SupportRequestWithDetails[]>;
  /** Null when the request does not exist. */
  update(id: string, change: SupportRequestUpdate): Promise<SupportRequestRecord | null>;
}
