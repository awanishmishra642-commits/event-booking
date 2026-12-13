import { randomUUID } from 'node:crypto';
import type {
  NewSupportRequest,
  SupportRequestRecord,
  SupportRequestRepository,
  SupportRequestStatus,
  SupportRequestUpdate,
  SupportRequestWithDetails,
} from '../../src/modules/support/support.repository.js';
import { InMemoryStore, type StoredUser } from './in-memory-store.js';

/**
 * In-memory SupportRequestRepository. Who asked comes from `findUser`, by default the
 * store's users; the test app passes a lookup into its user repository instead.
 */
export class InMemorySupportRequestRepository implements SupportRequestRepository {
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
      response: null,
      handledById: null,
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

  async listForUser(userId: string): Promise<SupportRequestWithDetails[]> {
    return this.store.supportRequests
      .filter((r) => r.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id))
      .map((r) => this.withDetails(r));
  }

  async list({ status }: { status?: SupportRequestStatus }): Promise<SupportRequestWithDetails[]> {
    return this.store.supportRequests
      .filter((r) => !status || r.status === status)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id))
      .map((r) => this.withDetails(r));
  }

  async update(
    id: string,
    { status, response, handledById, now }: SupportRequestUpdate,
  ): Promise<SupportRequestRecord | null> {
    const found = this.store.supportRequests.find((r) => r.id === id);
    if (!found) return null;
    if (status !== undefined) found.status = status;
    if (response !== undefined) found.response = response;
    found.handledById = handledById;
    found.updatedAt = now;
    return { ...found };
  }

  private withDetails(r: SupportRequestRecord): SupportRequestWithDetails {
    const event = this.store.events.find((e) => e.id === r.eventId);
    const user = this.findUser(r.userId);
    return {
      ...r,
      event: event ? { id: event.id, code: event.code, name: event.name } : null,
      user: { id: r.userId, name: user?.name ?? 'Unknown', email: user?.email ?? '' },
    };
  }
}
