import { z } from 'zod';

const MAX_SEATS = 1_000_000;

/** Business rule BR-2: a whole number of at least 1 (the upper bound is checked against stock). */
export const bookTicketsSchema = z.object({
  tickets: z
    .number({ error: 'Tickets must be a number' })
    .int('Tickets must be a whole number')
    .min(1, 'Book at least 1 ticket')
    .max(MAX_SEATS),
});

export const addSeatsSchema = z.object({
  seats: z
    .number({ error: 'Seats must be a number' })
    .int('Seats must be a whole number')
    .min(1, 'Add at least 1 seat')
    .max(MAX_SEATS),
});

/** Optional `Idempotency-Key` header: lets a client safely retry a booking request. */
export const idempotencyKeySchema = z
  .string()
  .regex(/^[\w-]{1,100}$/, 'Idempotency-Key must be 1-100 letters, digits, - or _')
  .optional();

export type BookTicketsInput = z.infer<typeof bookTicketsSchema>;
export type AddSeatsInput = z.infer<typeof addSeatsSchema>;
