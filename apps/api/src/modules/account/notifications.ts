import type { Logger } from 'pino';
import type { EventRepository } from '../events/event.repository.js';
import type { SupportRequestRepository } from '../support/support.repository.js';
import type { UserRepository } from '../users/user.repository.js';
import type { Mailer } from './mailer.js';

/** What customers are told about by email. Fire-and-forget: never fails the action. */
export interface Notifications {
  bookingConfirmed(booking: { userId: string; eventId: string; tickets: number }): void;
  supportReplied(requestId: string, body: string): void;
  supportResolved(requestId: string): void;
}

export const noNotifications: Notifications = {
  bookingConfirmed: () => undefined,
  supportReplied: () => undefined,
  supportResolved: () => undefined,
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Emails customers. Sends one at a time, in the order things happened. */
export class EmailNotifications implements Notifications {
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly mailer: Mailer,
    private readonly users: UserRepository,
    private readonly events: EventRepository,
    private readonly requests: SupportRequestRepository,
    private readonly appUrl: string,
    private readonly log?: Logger,
  ) {}

  bookingConfirmed({
    userId,
    eventId,
    tickets,
  }: {
    userId: string;
    eventId: string;
    tickets: number;
  }) {
    this.enqueue(async () => {
      const [user, event] = await Promise.all([
        this.users.findById(userId),
        this.events.findById(eventId),
      ]);
      if (!user || !event) return;
      await this.mailer.send({
        to: user.email,
        subject: `Your tickets for ${event.name}`,
        text: `Hi ${user.name},\n\nYou're booked: ${plural(tickets, 'ticket')} for ${event.name} at ${event.venue}, on ${event.startsAt.toUTCString()}.\n\nSee or cancel your bookings: ${this.appUrl}/bookings`,
      });
    });
  }

  supportReplied(requestId: string, body: string) {
    this.enqueue(async () => {
      const request = await this.requests.findDetailById(requestId);
      if (!request) return;
      await this.mailer.send({
        to: request.user.email,
        subject: `Support replied: ${title(request)}`,
        text: `Hi ${request.user.name},\n\nOur support team wrote:\n\n${body}\n\nReply or see the whole conversation: ${this.appUrl}/support`,
      });
    });
  }

  supportResolved(requestId: string) {
    this.enqueue(async () => {
      const request = await this.requests.findDetailById(requestId);
      if (!request) return;
      await this.mailer.send({
        to: request.user.email,
        subject: `Did we solve it? ${title(request)}`,
        text: `Hi ${request.user.name},\n\nWe've marked your request as resolved. Did that solve your problem? Let us know, or reopen it, here: ${this.appUrl}/support`,
      });
    });
  }

  private enqueue(job: () => Promise<void>) {
    this.queue = this.queue
      .then(job)
      .catch((err: unknown) => this.log?.error({ err }, 'Could not send a notification email'));
  }
}

function title(request: {
  kind: string;
  event: { name: string } | null;
  tickets: number | null;
}): string {
  const parts = [request.kind === 'BULK_BOOKING' ? 'Group booking' : 'General question'];
  if (request.event) parts.push(request.event.name);
  if (request.tickets) parts.push(plural(request.tickets, 'ticket'));
  return parts.join(' · ');
}
