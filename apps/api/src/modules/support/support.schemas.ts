import { z } from 'zod';

/** Bookings above this go through support instead of the booking form. */
export const SELF_SERVICE_TICKET_LIMIT = 10;
const MAX_BULK_TICKETS = 10_000;

const message = z
  .string({ error: 'Message is required' })
  .trim()
  .min(1, 'Tell us what you need')
  .max(2000, 'Keep it under 2000 characters');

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

export const supportStatusSchema = z.enum(['OPEN', 'RESOLVED']);

export const listSupportRequestsQuery = z.object({ status: supportStatusSchema.optional() });

export const updateSupportRequestSchema = z
  .object({
    status: supportStatusSchema.optional(),
    response: z.string().trim().min(1, 'Reply cannot be empty').max(2000).optional(),
  })
  .refine((v) => v.status !== undefined || v.response !== undefined, {
    message: 'Send a status, a response, or both',
  });

export type CreateSupportRequestInput = z.infer<typeof createSupportRequestSchema>;
export type UpdateSupportRequestInput = z.infer<typeof updateSupportRequestSchema>;
