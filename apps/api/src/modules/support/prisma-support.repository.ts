import type { Database } from '../../shared/db/prisma.js';
import type {
  NewSupportRequest,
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
  message: true,
  status: true,
  response: true,
  handledById: true,
  createdAt: true,
  updatedAt: true,
} as const;

const detailFields = {
  ...requestFields,
  event: { select: { id: true, code: true, name: true } },
  user: { select: { id: true, name: true, email: true } },
} as const;

/** P2025: "record to update not found". */
const isNotFound = (err: unknown) =>
  typeof err === 'object' && err !== null && 'code' in err && err.code === 'P2025';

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

  listForUser(userId: string): Promise<SupportRequestWithDetails[]> {
    return this.db.supportRequest.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: detailFields,
    });
  }

  list({ status }: { status?: SupportRequestStatus }): Promise<SupportRequestWithDetails[]> {
    return this.db.supportRequest.findMany({
      where: status ? { status } : {},
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: detailFields,
    });
  }

  async update(
    id: string,
    { status, response, handledById, now }: SupportRequestUpdate,
  ): Promise<SupportRequestRecord | null> {
    try {
      return await this.db.supportRequest.update({
        where: { id },
        data: { status, response, handledById, updatedAt: now },
        select: requestFields,
      });
    } catch (err) {
      if (isNotFound(err)) return null;
      throw err;
    }
  }
}
