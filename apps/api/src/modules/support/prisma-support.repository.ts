import type { Window } from '../../shared/paging.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { Database } from '../../shared/db/prisma.js';
import type {
  NewSupportMessage,
  NewSupportRequest,
  SupportMessage,
  SupportRequestRecord,
  SupportRequestRepository,
  SupportRequestStatus,
  SupportRequestUpdate,
  SupportRequestWithDetails,
} from './support.repository.js';

const requestFields = {
  id: true,
  userId: true,
  kind: true,
  eventId: true,
  tickets: true,
  contactEmail: true,
  message: true,
  status: true,
  handledById: true,
  bookingId: true,
  createdAt: true,
  updatedAt: true,
} as const;

const messageFields = {
  id: true,
  body: true,
  fromStaff: true,
  createdAt: true,
  author: { select: { id: true, name: true } },
} as const;

const detailFields = {
  ...requestFields,
  event: { select: { id: true, code: true, name: true } },
  user: { select: { id: true, name: true, email: true } },
  messages: { select: messageFields, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
} satisfies Prisma.SupportRequestSelect;

/** P2025: "record to update not found"; P2003: a foreign key (the request) is missing. */
const hasCode = (err: unknown, code: string) =>
  typeof err === 'object' && err !== null && 'code' in err && err.code === code;

/** PostgreSQL-backed SupportRequestRepository. */
export class PrismaSupportRequestRepository implements SupportRequestRepository {
  constructor(private readonly db: Database) {}

  create({ now, ...data }: NewSupportRequest): Promise<SupportRequestRecord> {
    return this.db.supportRequest.create({
      data: { ...data, createdAt: now, updatedAt: now },
      select: requestFields,
    });
  }

  findById(id: string): Promise<SupportRequestRecord | null> {
    return this.db.supportRequest.findUnique({ where: { id }, select: requestFields });
  }

  findDetailById(id: string): Promise<SupportRequestWithDetails | null> {
    return this.db.supportRequest.findUnique({ where: { id }, select: detailFields });
  }

  listForUser(userId: string, window?: Window): Promise<SupportRequestWithDetails[]> {
    return this.db.supportRequest.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: detailFields,
      ...window,
    });
  }

  countForUser(userId: string): Promise<number> {
    return this.db.supportRequest.count({ where: { userId } });
  }

  list({
    status,
    ...window
  }: { status?: SupportRequestStatus } & Partial<Window>): Promise<SupportRequestWithDetails[]> {
    return this.db.supportRequest.findMany({
      where: status ? { status } : {},
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: detailFields,
      ...window,
    });
  }

  count({ status }: { status?: SupportRequestStatus }): Promise<number> {
    return this.db.supportRequest.count({ where: status ? { status } : {} });
  }

  async addMessage({ requestId, now, ...data }: NewSupportMessage): Promise<SupportMessage | null> {
    try {
      const [message] = await this.db.$transaction([
        this.db.supportMessage.create({
          data: { ...data, requestId, createdAt: now },
          select: messageFields,
        }),
        this.db.supportRequest.update({ where: { id: requestId }, data: { updatedAt: now } }),
      ]);
      return message;
    } catch (err) {
      if (hasCode(err, 'P2003') || hasCode(err, 'P2025')) return null;
      throw err;
    }
  }

  async update(
    id: string,
    { status, from, handledById, bookingId, now }: SupportRequestUpdate,
  ): Promise<SupportRequestRecord | null> {
    try {
      if (from) {
        // One conditional UPDATE: Postgres re-checks the status after any wait for the row,
        // so of several racing changes from the same status exactly one wins.
        const { count } = await this.db.supportRequest.updateMany({
          where: { id, status: { in: from } },
          data: { status, handledById, bookingId, updatedAt: now },
        });
        if (count === 0) return null;
        return await this.db.supportRequest.findUnique({ where: { id }, select: requestFields });
      }
      return await this.db.supportRequest.update({
        where: { id },
        data: { status, handledById, bookingId, updatedAt: now },
        select: requestFields,
      });
    } catch (err) {
      if (hasCode(err, 'P2025')) return null;
      throw err;
    }
  }
}
