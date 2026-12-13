import type { Window } from '../../src/shared/paging.js';
import { randomUUID } from 'node:crypto';
import type {
  NewSupportMessage,
  NewSupportRequest,
  SupportMessage,
  SupportRequestRecord,
  SupportRequestRepository,
  SupportRequestStatus,
  SupportRequestUpdate,
  SupportRequestWithDetails,
} from '../../src/modules/support/support.repository.js';
import { InMemoryStore, type StoredUser } from './in-memory-store.js';

interface StoredMessage {
  id: string;
  requestId: string;
  authorId: string;
  fromStaff: boolean;
  body: string;
  createdAt: Date;
}

/**
 * In-memory SupportRequestRepository. People come from `findUser`, by default the store's
 * users; the test app passes a lookup into its user repository instead.
 */
export class InMemorySupportRequestRepository implements SupportRequestRepository {
  private readonly messages: StoredMessage[] = [];

  constructor(
    private readonly store = new InMemoryStore(),
    private readonly findUser: (id: string) => StoredUser | undefined = (id) =>
      store.users.find((u) => u.id === id),
  ) {}

  async create({ now, ...data }: NewSupportRequest): Promise<SupportRequestRecord> {
    const record: SupportRequestRecord = {
      id: randomUUID(),
      ...data,
      status: 'OPEN',
      handledById: null,
      bookingId: null,
      createdAt: now,
      updatedAt: now,
    };
    this.store.supportRequests.push(record);
    return { ...record };
  }

  async findById(id: string): Promise<SupportRequestRecord | null> {
    const found = this.store.supportRequests.find((r) => r.id === id);
    return found ? { ...found } : null;
  }

  async findDetailById(id: string): Promise<SupportRequestWithDetails | null> {
    const found = this.store.supportRequests.find((r) => r.id === id);
    return found ? this.withDetails(found) : null;
  }

  async listForUser(userId: string, window?: Window): Promise<SupportRequestWithDetails[]> {
    const rows = this.store.supportRequests
      .filter((r) => r.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id));
    return slice(rows, window).map((r) => this.withDetails(r));
  }

  async countForUser(userId: string): Promise<number> {
    return this.store.supportRequests.filter((r) => r.userId === userId).length;
  }

  async list({
    status,
    ...window
  }: { status?: SupportRequestStatus } & Partial<Window>): Promise<SupportRequestWithDetails[]> {
    const rows = this.store.supportRequests
      .filter((r) => !status || r.status === status)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));
    return slice(rows, window).map((r) => this.withDetails(r));
  }

  async count({ status }: { status?: SupportRequestStatus }): Promise<number> {
    return this.store.supportRequests.filter((r) => !status || r.status === status).length;
  }

  async addMessage({ now, ...data }: NewSupportMessage): Promise<SupportMessage | null> {
    const request = this.store.supportRequests.find((r) => r.id === data.requestId);
    if (!request) return null;
    const message: StoredMessage = { id: randomUUID(), ...data, createdAt: now };
    this.messages.push(message);
    request.updatedAt = now;
    return this.toMessage(message);
  }

  async update(
    id: string,
    { status, from, handledById, bookingId, now }: SupportRequestUpdate,
  ): Promise<SupportRequestRecord | null> {
    const found = this.store.supportRequests.find((r) => r.id === id);
    if (!found || (from && !from.includes(found.status))) return null;
    if (status !== undefined) found.status = status;
    if (handledById !== undefined) found.handledById = handledById;
    if (bookingId !== undefined) found.bookingId = bookingId;
    found.updatedAt = now;
    return { ...found };
  }

  private toMessage({ id, body, fromStaff, authorId, createdAt }: StoredMessage): SupportMessage {
    return {
      id,
      body,
      fromStaff,
      author: { id: authorId, name: this.findUser(authorId)?.name ?? 'Unknown' },
      createdAt,
    };
  }

  private withDetails(r: SupportRequestRecord): SupportRequestWithDetails {
    const event = this.store.events.find((e) => e.id === r.eventId);
    const user = this.findUser(r.userId);
    return {
      ...r,
      event: event ? { id: event.id, code: event.code, name: event.name } : null,
      user: { id: r.userId, name: user?.name ?? 'Unknown', email: user?.email ?? '' },
      messages: this.messages
        .filter((m) => m.requestId === r.id)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .map((m) => this.toMessage(m)),
    };
  }
}

function slice<T>(rows: T[], window?: Partial<Window>): T[] {
  const skip = window?.skip ?? 0;
  return rows.slice(skip, window?.take === undefined ? undefined : skip + window.take);
}
