import { z } from 'zod';

/** Bookings above this go through support (same limit as the API). */
export const SELF_SERVICE_TICKET_LIMIT = 10;

/** The form's raw values: every input is a string. */
export interface SupportFormValues {
  kind: 'BULK_BOOKING' | 'GENERAL';
  eventId: string;
  tickets: string;
  contactEmail: string;
  message: string;
}

/** What the API takes. A general question sends only kind and message. */
export type SupportRequestInput =
  | {
      kind: 'BULK_BOOKING';
      eventId: string;
      tickets: number;
      /** Left out to book on the customer's own account. */
      contactEmail?: string;
      message: string;
    }
  | { kind: 'GENERAL'; message: string };

/** Ready-made starts for common requests; the customer fills in the details. */
export const SUPPORT_TEMPLATES: {
  label: string;
  kind: SupportFormValues['kind'];
  message: string;
}[] = [
  {
    label: 'Group booking',
    kind: 'BULK_BOOKING',
    message:
      "Hi! We're booking for a group and would like seats together if possible. Group details: ",
  },
  {
    label: 'Change a booking',
    kind: 'GENERAL',
    message: "Hi! I'd like to change one of my bookings. What I need changed: ",
  },
  {
    label: 'Refund question',
    kind: 'GENERAL',
    message: 'Hi! I have a question about a refund for my booking: ',
  },
  {
    label: 'Accessibility needs',
    kind: 'GENERAL',
    message: 'Hi! I need accessible seating or help at the venue. What would help: ',
  },
];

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
    contactEmail: z
      .string()
      .trim()
      .refine((v) => v === '' || z.email().safeParse(v).success, 'Enter a valid email address')
      .transform((v) => v || undefined),
    message,
  }),
  z.object({ kind: z.literal('GENERAL'), message }),
]);
