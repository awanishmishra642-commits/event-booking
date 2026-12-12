import { z } from 'zod';
import { fromZonedInput, toZonedInput } from '../../lib/timezone';
import { EVENT_CATEGORIES, type EventCategory, type TicketEvent } from '../../lib/types';

/** Venues default to India, where Stubly's events are (same default as the API). */
export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

/** Form values are the raw input strings; the API rules are checked here, then converted. */
export const eventFormSchema = z
  .object({
    code: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9-]{3,20}$/, 'Code must be 3-20 letters, digits or dashes'),
    name: z.string().trim().min(1, 'Name is required').max(200, 'Name is too long'),
    venue: z.string().trim().min(1, 'Venue is required').max(200, 'Venue is too long'),
    category: z
      .string()
      .refine((v) => (EVENT_CATEGORIES as readonly string[]).includes(v), 'Choose a category'),
    /** Wall-clock time at the venue ("yyyy-mm-ddThh:mm"), read in `timezone`. */
    startsAt: z
      .string()
      .min(1, 'Choose a date and time')
      .refine((v) => !v || !Number.isNaN(new Date(v).getTime()), 'Enter a valid date and time'),
    timezone: z.string().min(1, 'Choose a time zone'),
    price: z
      .string()
      .trim()
      .min(1, 'Price is required')
      .refine((v) => !v || Number.isFinite(Number(v)), 'Enter a valid price')
      .refine((v) => !v || Number(v) >= 0, 'Price cannot be negative')
      .refine(
        (v) => !v || Number(v) < 0 || /^\d+(\.\d{1,2})?$/.test(v),
        'Price can have at most 2 decimals',
      ),
    seatsAvailable: z
      .string()
      .trim()
      .min(1, 'Seats is required')
      .refine((v) => !v || Number.isInteger(Number(v)), 'Seats must be a whole number')
      .refine((v) => !v || Number(v) >= 0, 'Seats cannot be negative'),
  })
  // "In the future" depends on the venue's zone, so it is checked with both fields.
  .superRefine(({ startsAt, timezone }, ctx) => {
    if (!startsAt || !timezone) return;
    const instant = new Date(fromZonedInput(startsAt, timezone)).getTime();
    if (!Number.isNaN(instant) && instant <= Date.now()) {
      ctx.addIssue({
        code: 'custom',
        path: ['startsAt'],
        message: 'Event must start in the future',
      });
    }
  });

export type EventFormValues = z.infer<typeof eventFormSchema>;
export type EventPayload = Omit<TicketEvent, 'id' | 'createdAt' | 'updatedAt'>;

export const emptyEventForm: EventFormValues = {
  code: '',
  name: '',
  venue: '',
  category: '',
  startsAt: '',
  timezone: DEFAULT_TIMEZONE,
  price: '',
  seatsAvailable: '',
};

export function toFormValues(event: TicketEvent): EventFormValues {
  return {
    code: event.code,
    name: event.name,
    venue: event.venue,
    category: event.category,
    startsAt: toZonedInput(event.startsAt, event.timezone),
    timezone: event.timezone,
    price: String(event.price),
    seatsAvailable: String(event.seatsAvailable),
  };
}

/** Converts validated form strings into the API's types. */
export function toPayload(values: EventFormValues): EventPayload {
  return {
    code: values.code.trim().toUpperCase(),
    name: values.name.trim(),
    venue: values.venue.trim(),
    category: values.category as EventCategory,
    startsAt: fromZonedInput(values.startsAt, values.timezone),
    timezone: values.timezone,
    price: Number(values.price),
    seatsAvailable: Number(values.seatsAvailable),
  };
}
