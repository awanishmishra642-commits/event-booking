import { z } from 'zod';
import { EVENT_CATEGORIES, type EventCategory, type TicketEvent } from '../../lib/types';

/** Form values are the raw input strings; the API rules are checked here, then converted. */
export const eventFormSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{3,20}$/, 'Code must be 3-20 letters, digits or dashes'),
  name: z.string().trim().min(1, 'Name is required').max(200, 'Name is too long'),
  venue: z.string().trim().min(1, 'Venue is required').max(200, 'Venue is too long'),
  category: z
    .string()
    .refine((v) => (EVENT_CATEGORIES as readonly string[]).includes(v), 'Choose a category'),
  startsAt: z
    .string()
    .min(1, 'Choose a date and time')
    .refine((v) => !v || !Number.isNaN(new Date(v).getTime()), 'Enter a valid date and time')
    .refine((v) => !v || new Date(v).getTime() > Date.now(), 'Event must start in the future'),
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
});

export type EventFormValues = z.infer<typeof eventFormSchema>;
export type EventPayload = Omit<TicketEvent, 'id' | 'createdAt' | 'updatedAt'>;

const pad = (n: number) => String(n).padStart(2, '0');

/** ISO instant → value for <input type="datetime-local"> in the user's timezone. */
export function toLocalInput(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const emptyEventForm: EventFormValues = {
  code: '',
  name: '',
  venue: '',
  category: '',
  startsAt: '',
  price: '',
  seatsAvailable: '',
};

export function toFormValues(event: TicketEvent): EventFormValues {
  return {
    code: event.code,
    name: event.name,
    venue: event.venue,
    category: event.category,
    startsAt: toLocalInput(event.startsAt),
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
    startsAt: new Date(values.startsAt).toISOString(),
    price: Number(values.price),
    seatsAvailable: Number(values.seatsAvailable),
  };
}
