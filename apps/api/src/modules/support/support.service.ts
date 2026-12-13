import type { Clock } from '../../shared/clock.js';
import { AppError } from '../../shared/errors/app-error.js';
import type { EventRepository } from '../events/event.repository.js';
import type { CreateSupportRequestInput, UpdateSupportRequestInput } from './support.schemas.js';
import type {
  SupportRequestRecord,
  SupportRequestRepository,
  SupportRequestStatus,
  SupportRequestWithDetails,
} from './support.repository.js';

export type SupportRequestView = SupportRequestRecord & {
  event: { id: string; code: string; name: string } | null;
};

/** Customer questions and bulk-booking requests, answered by SUPPORT or ADMIN staff. */
export class SupportService {
  constructor(
    private readonly requests: SupportRequestRepository,
    private readonly events: EventRepository,
    private readonly clock: Clock,
  ) {}

  async create(userId: string, input: CreateSupportRequestInput): Promise<SupportRequestView> {
    const event = input.eventId ? await this.events.findById(input.eventId) : null;
    if (input.eventId && !event) throw new AppError('NOT_FOUND', 'Event not found');

    const record = await this.requests.create({
      userId,
      kind: input.kind,
      eventId: event?.id ?? null,
      tickets: input.kind === 'BULK_BOOKING' ? input.tickets : null,
      message: input.message,
      now: this.clock.now(),
    });
    return { ...record, event: event && { id: event.id, code: event.code, name: event.name } };
  }

  listMine(userId: string): Promise<SupportRequestWithDetails[]> {
    return this.requests.listForUser(userId);
  }

  inbox(status?: SupportRequestStatus): Promise<SupportRequestWithDetails[]> {
    return this.requests.list({ status });
  }

  async update(
    id: string,
    staffId: string,
    change: UpdateSupportRequestInput,
  ): Promise<SupportRequestRecord> {
    const updated = await this.requests.update(id, {
      ...change,
      handledById: staffId,
      now: this.clock.now(),
    });
    if (!updated) throw new AppError('NOT_FOUND', 'Support request not found');
    return updated;
  }
}
