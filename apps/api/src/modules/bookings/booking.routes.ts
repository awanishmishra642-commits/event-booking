import { pagingQuery } from '../../shared/paging.js';
import { Router } from 'express';
import { z } from 'zod';
import { parseIdOr404, parseOrThrow, validateBody } from '../../shared/middleware/validate.js';
import { requireAuth } from '../auth/auth.middleware.js';
import type { TokenService } from '../auth/auth.types.js';
import { bookTicketsSchema, idempotencyKeySchema } from './booking.schemas.js';
import type { BookingService } from './booking.service.js';

const headersSchema = z.object({ 'idempotency-key': idempotencyKeySchema });

/**
 * POST /api/events/:id/book, GET /api/bookings/me, POST /api/bookings/:id/cancel.
 * Every route needs a logged-in user; the user id always comes from the token, never the body.
 */
export function bookingsRouter(bookings: BookingService, tokens: TokenService): Router {
  const router = Router();
  const auth = requireAuth(tokens);

  router.post('/events/:id/book', auth, validateBody(bookTicketsSchema), async (req, res) => {
    const eventId = parseIdOr404(req.params.id, 'Event not found');
    const { 'idempotency-key': key } = parseOrThrow(headersSchema, {
      'idempotency-key': req.get('idempotency-key'),
    });

    const { booking, replayed } = await bookings.book(req.auth!.userId, eventId, req.body, key);
    if (replayed) res.set('Idempotent-Replayed', 'true');
    res.status(replayed ? 200 : 201).json(booking);
  });

  router.get('/bookings/me', auth, async (req, res) => {
    res.json(await bookings.pageMine(req.auth!.userId, parseOrThrow(pagingQuery, req.query)));
  });

  router.post('/bookings/:id/cancel', auth, async (req, res) => {
    const bookingId = parseIdOr404(req.params.id, 'Booking not found');
    res.json(await bookings.cancel(req.auth!.userId, bookingId));
  });

  return router;
}
