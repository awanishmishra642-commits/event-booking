import { z } from 'zod';

/** Bookings above this go through support instead of the booking form. */
export const SELF_SERVICE_TICKET_LIMIT = 10;
const MAX_BULK_TICKETS = 10_000;

const text = (empty: string) =>
  z.string({ error: empty }).trim().min(1, empty).max(2000, 'Keep it under 2000 characters');

const message = text('Tell us what you need');

const bulkBooking = z.object({
  kind: z.literal('BULK_BOOKING'),
  eventId: z.uuid('Choose an event'),
  tickets: z
    .number({ error: 'Tickets must be a number' })
    .int('Tickets must be a whole number')
    .min(
      SELF_SERVICE_TICKET_LIMIT + 1,
      `Up to ${SELF_SERVICE_TICKET_LIMIT} tickets can be booked directly`,
    )
    .max(MAX_BULK_TICKETS),
  /** The account the tickets are booked on (usually the customer's own). */
  contactEmail: z
    .string({ error: 'Enter the email of the account to book on' })
    .trim()
    .toLowerCase()
    .pipe(z.email('Enter a valid email address').max(254)),
  message,
});

const general = z.object({
  kind: z.literal('GENERAL'),
  eventId: z.uuid('Choose an event').optional(),
  message,
});

export const createSupportRequestSchema = z.discriminatedUnion('kind', [bulkBooking, general], {
  error: 'Kind must be BULK_BOOKING or GENERAL',
});

export const supportStatusSchema = z.enum(['OPEN', 'RESOLVED', 'CLOSED']);

export const listSupportRequestsQuery = z.object({ status: supportStatusSchema.optional() });

export const sendMessageSchema = z.object({ body: text('Write a message') });

/** The customer's answer to "Did this solve your problem?". */
export const feedbackSchema = z.object({
  resolved: z.boolean({ error: 'Say whether it was resolved' }),
  /** Why not, when reopening. */
  message: text('Write a message').optional(),
});

export type CreateSupportRequestInput = z.infer<typeof createSupportRequestSchema>;
export type FeedbackInput = z.infer<typeof feedbackSchema>;
