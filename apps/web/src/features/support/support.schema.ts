import { z } from 'zod';

/** Bookings above this go through support (same limit as the API). */
export const SELF_SERVICE_TICKET_LIMIT = 10;

/** The form's raw values: every input is a string. */
export interface SupportFormValues {
  kind: 'BULK_BOOKING' | 'GENERAL';
  eventId: string;
  tickets: string;
  message: string;
}

/** What the API takes. A general question sends only kind and message. */
export type SupportRequestInput =
  | { kind: 'BULK_BOOKING'; eventId: string; tickets: number; message: string }
  | { kind: 'GENERAL'; message: string };

const message = z
  .string()
  .trim()
  .min(1, 'Tell us what you need')
  .max(2000, 'Keep it under 2000 characters');

/** Same rules as the API, checked before sending. */
export const supportFormSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('BULK_BOOKING'),
    eventId: z.string().min(1, 'Choose an event'),
    tickets: z
      .string()
      .trim()
      .min(1, 'Enter the number of tickets')
      .transform(Number)
      .pipe(
        z
          .number({ error: 'Enter the number of tickets' })
          .int('Tickets must be a whole number')
          .min(
            SELF_SERVICE_TICKET_LIMIT + 1,
            `Up to ${SELF_SERVICE_TICKET_LIMIT} tickets can be booked directly`,
          )
          .max(10_000, 'For more than 10,000 tickets, write to us in a general question'),
      ),
    message,
  }),
  z.object({ kind: z.literal('GENERAL'), message }),
]);
