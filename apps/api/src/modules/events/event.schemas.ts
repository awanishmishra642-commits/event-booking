import { z } from 'zod';
import { hasAtMostTwoDecimals } from '../../shared/money.js';
import { EVENT_CATEGORIES } from './event.types.js';

const MAX_PRICE = 1_000_000;
const MAX_SEATS = 1_000_000;

/** Query strings send "" for cleared inputs; treat that the same as "not provided". */
const emptyToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const upperCase = (value: unknown) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

const category = z.preprocess(
  upperCase,
  z.enum(EVENT_CATEGORIES, { error: `Category must be one of ${EVENT_CATEGORIES.join(', ')}` }),
);

/** ISO 8601 with an explicit timezone, so "19:30" is never ambiguous. */
const isoDateTime = z.iso
  .datetime({
    offset: true,
    error: 'Use an ISO date-time with timezone, e.g. 2030-06-01T19:30:00Z',
  })
  .transform((value) => new Date(value));

/** Venues default to India, where Stubly's events are. */
export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

/** An IANA time zone the runtime knows, e.g. "Europe/London". */
const timezone = z
  .string()
  .trim()
  .refine((zone) => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: zone });
      return true;
    } catch {
      return false;
    }
  }, 'Unknown time zone; use an IANA name like Asia/Kolkata');

const price = z
  .number()
  .min(0, 'Price cannot be negative')
  .max(MAX_PRICE)
  .refine(hasAtMostTwoDecimals, 'Price can have at most 2 decimals');

const eventFields = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{3,20}$/, 'Code must be 3-20 letters, digits or dashes'),
  name: z.string().trim().min(1, 'Name is required').max(200),
  venue: z.string().trim().min(1, 'Venue is required').max(200),
  category,
  startsAt: isoDateTime,
  price,
  seatsAvailable: z.number().int('Seats must be a whole number').min(0).max(MAX_SEATS),
  timezone,
});

/** New events default to India time; updates only change the zone when it is sent. */
export const createEventSchema = eventFields.extend({
  timezone: timezone.default(DEFAULT_TIMEZONE),
});

export const updateEventSchema = eventFields
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, 'Provide at least one field to update');

const optionalText = z.preprocess(emptyToUndefined, z.string().trim().min(1).max(100).optional());
const optionalPrice = z.preprocess(
  emptyToUndefined,
  z.coerce.number().min(0).max(MAX_PRICE).optional(),
);

export const searchEventsSchema = z
  .object({
    q: optionalText,
    venue: optionalText,
    category: z.preprocess(emptyToUndefined, category.optional()),
    from: z.preprocess(emptyToUndefined, isoDateTime.optional()),
    to: z.preprocess(emptyToUndefined, isoDateTime.optional()),
    minPrice: optionalPrice,
    maxPrice: optionalPrice,
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine((s) => !(s.from && s.to && s.from > s.to), {
    path: ['to'],
    message: '"to" must be on or after "from"',
  })
  .refine(
    (s) => !(s.minPrice !== undefined && s.maxPrice !== undefined && s.minPrice > s.maxPrice),
    {
      path: ['maxPrice'],
      message: 'maxPrice must be greater than or equal to minPrice',
    },
  );

/** Validated create input. The time zone may be left out; the service then uses the default. */
export type CreateEventInput = Omit<z.infer<typeof createEventSchema>, 'timezone'> & {
  timezone?: string;
};
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type SearchEventsQuery = z.infer<typeof searchEventsSchema>;
