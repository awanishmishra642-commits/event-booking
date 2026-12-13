import { pageOf, windowOf, type Page, type PagingQuery } from '../../shared/paging.js';
import { noNotifications, type Notifications } from '../account/notifications.js';
import type { Clock } from '../../shared/clock.js';
import { AppError } from '../../shared/errors/app-error.js';
import type { BookingService } from '../bookings/booking.service.js';
import type { EventRepository } from '../events/event.repository.js';
import type { UserRepository } from '../users/user.repository.js';
import type {
  BookRequestInput,
  CreateSupportRequestInput,
  FeedbackInput,
} from './support.schemas.js';
import type {
  SupportRequestRecord,
  SupportRequestRepository,
  SupportRequestStatus,
  SupportRequestWithDetails,
} from './support.repository.js';

/** Who is acting: the customer who asked, or support staff. */
export interface Actor {
  userId: string;
  staff: boolean;
}

const stateError = (message: string) => new AppError('SUPPORT_REQUEST_STATE', message);
const notFound = () => new AppError('NOT_FOUND', 'Support request not found');

/**
 * Customer questions and bulk-booking requests, answered by SUPPORT or ADMIN staff.
 * A request is a conversation: OPEN → RESOLVED (staff) → CLOSED (customer confirms),
 * or back to OPEN when the customer says it is not solved.
 */
export class SupportService {
  constructor(
    private readonly requests: SupportRequestRepository,
    private readonly events: EventRepository,
    private readonly users: UserRepository,
    private readonly bookings: BookingService,
    private readonly clock: Clock,
    private readonly notifications: Notifications = noNotifications,
  ) {}

  async create(
    userId: string,
    input: CreateSupportRequestInput,
  ): Promise<SupportRequestWithDetails> {
    if (input.eventId && !(await this.events.findById(input.eventId))) {
      throw new AppError('NOT_FOUND', 'Event not found');
    }
    const record = await this.requests.create({
      userId,
      kind: input.kind,
      eventId: input.eventId ?? null,
      tickets: input.kind === 'BULK_BOOKING' ? input.tickets : null,
      contactEmail: (input.kind === 'BULK_BOOKING' && input.contactEmail) || null,
      message: input.message,
      now: this.clock.now(),
    });
    return this.detail(record.id);
  }

  async listMine(userId: string, paging: PagingQuery): Promise<Page<SupportRequestWithDetails>> {
    const [rows, total] = await Promise.all([
      this.requests.listForUser(userId, windowOf(paging)),
      this.requests.countForUser(userId),
    ]);
    return pageOf(rows, total, paging);
  }

  /** Oldest first, so the longest-waiting request is at the top. */
  async inbox(
    status: SupportRequestStatus | undefined,
    paging: PagingQuery,
  ): Promise<Page<SupportRequestWithDetails>> {
    const [rows, total] = await Promise.all([
      this.requests.list({ status, ...windowOf(paging) }),
      this.requests.count({ status }),
    ]);
    return pageOf(rows, total, paging);
  }

  /** Either side writes in the conversation; the customer only while it is open. */
  async sendMessage(actor: Actor, id: string, body: string): Promise<SupportRequestWithDetails> {
    const request = await this.visibleTo(actor, id);
    if (request.status === 'CLOSED') throw stateError('This request is closed');
    if (!actor.staff && request.status === 'RESOLVED') {
      throw stateError('Tell us whether this solved your problem to reopen it');
    }
    await this.requests.addMessage({
      requestId: id,
      authorId: actor.userId,
      fromStaff: actor.staff,
      body,
      now: this.clock.now(),
    });
    if (actor.staff) this.notifications.supportReplied(id, body);
    return this.detail(id);
  }

  async resolve(staffId: string, id: string): Promise<SupportRequestWithDetails> {
    const request = await this.visibleTo({ userId: staffId, staff: true }, id);
    if (request.status !== 'OPEN') throw stateError('Only open requests can be resolved');
    const changed = await this.requests.update(id, {
      status: 'RESOLVED',
      from: ['OPEN'],
      handledById: staffId,
      now: this.clock.now(),
    });
    if (!changed) throw stateError('Only open requests can be resolved');
    this.notifications.supportResolved(id);
    return this.detail(id);
  }

  /** The customer answers "Did this solve your problem?": yes closes, no reopens. */
  async feedback(
    userId: string,
    id: string,
    { resolved, message }: FeedbackInput,
  ): Promise<SupportRequestWithDetails> {
    const request = await this.visibleTo({ userId, staff: false }, id);
    if (request.status !== 'RESOLVED') {
      throw stateError('Feedback is only asked for once support resolves a request');
    }
    const now = this.clock.now();
    // Change the status first, atomically: of a "yes" and a "no" sent together, one wins.
    const changed = await this.requests.update(id, {
      status: resolved ? 'CLOSED' : 'OPEN',
      from: ['RESOLVED'],
      now,
    });
    if (!changed) throw stateError('Feedback is only asked for once support resolves a request');
    if (!resolved && message) {
      await this.requests.addMessage({
        requestId: id,
        authorId: userId,
        fromStaff: false,
        body: message,
        now,
      });
    }
    return this.detail(id);
  }

  /**
   * Staff book a group request, once. By default: the tickets asked for, on the account
   * the request names, or else on the account of whoever asked. Staff can change both to
   * what was agreed in the chat.
   */
  async book(
    staffId: string,
    id: string,
    change: BookRequestInput = {},
  ): Promise<SupportRequestWithDetails> {
    const request = await this.visibleTo({ userId: staffId, staff: true }, id);
    if (request.kind !== 'BULK_BOOKING' || !request.eventId) {
      throw stateError('Only group booking requests can be booked');
    }
    if (request.bookingId) throw stateError('Tickets were already booked for this request');
    if (request.status === 'CLOSED') throw stateError('This request is closed');

    const tickets = change.tickets ?? request.tickets;
    if (!tickets) throw stateError('Say how many tickets to book');
    const email = change.email ?? request.contactEmail;
    const customer = email
      ? await this.users.findByEmail(email)
      : await this.users.findById(request.userId);
    if (!customer) {
      throw new AppError(
        'NOT_FOUND',
        `No account uses ${email}. Check the email, or ask the customer to sign up with it.`,
      );
    }
    const event = await this.events.findById(request.eventId);
    if (!event) throw new AppError('NOT_FOUND', 'Event not found');

    // Booking and linking it to the request are one transaction; a racing second booking
    // for this request fails with SUPPORT_REQUEST_STATE and takes no seats.
    await this.bookings.bookForCustomer(staffId, customer.id, event.id, tickets, id);
    const now = this.clock.now();
    await this.requests.update(id, { handledById: staffId, now });
    const body = `Booked ${tickets} tickets for ${event.name} on ${customer.email}.`;
    await this.requests.addMessage({
      requestId: id,
      authorId: staffId,
      fromStaff: true,
      body,
      now,
    });
    this.notifications.supportReplied(id, body);
    return this.detail(id);
  }

  /** Staff see every request; a customer only their own (others look like they don't exist). */
  private async visibleTo(actor: Actor, id: string): Promise<SupportRequestRecord> {
    const request = await this.requests.findById(id);
    if (!request || (!actor.staff && request.userId !== actor.userId)) throw notFound();
    return request;
  }

  private async detail(id: string): Promise<SupportRequestWithDetails> {
    const detail = await this.requests.findDetailById(id);
    if (!detail) throw notFound();
    return detail;
  }
}
