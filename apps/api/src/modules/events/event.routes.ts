import { Router, type RequestHandler } from 'express';
import { parseIdOr404, parseOrThrow, validateBody } from '../../shared/middleware/validate.js';
import { addSeatsSchema } from '../bookings/booking.schemas.js';
import { requireAuth, requireRole } from '../auth/auth.middleware.js';
import type { TokenService } from '../auth/auth.types.js';
import { createEventSchema, searchEventsSchema, updateEventSchema } from './event.schemas.js';
import type { EventService } from './event.service.js';

const eventId = (raw: string | undefined) => parseIdOr404(raw, 'Event not found');

/** /api/events. Anyone may browse (so events can be shared and found); writes need ADMIN. */
export function eventsRouter(events: EventService, tokens: TokenService): Router {
  const router = Router();
  const adminOnly = [requireAuth(tokens), requireRole('ADMIN')];

  // Listing is a search with no filters, so both paths share one handler.
  // '/search' is registered before '/:id' so it is never mistaken for an id.
  const list: RequestHandler = async (req, res) => {
    res.json(await events.search(parseOrThrow(searchEventsSchema, req.query)));
  };
  router.get('/', list);
  router.get('/search', list);

  router.get('/:id', async (req, res) => {
    res.json(await events.getById(eventId(req.params.id)));
  });

  router.post('/', ...adminOnly, validateBody(createEventSchema), async (req, res) => {
    res.status(201).json(await events.create(req.body));
  });

  router.put('/:id', ...adminOnly, validateBody(updateEventSchema), async (req, res) => {
    res.json(await events.update(eventId(req.params.id), req.body));
  });

  router.post('/:id/add-seats', ...adminOnly, validateBody(addSeatsSchema), async (req, res) => {
    res.json(await events.addSeats(eventId(req.params.id), req.body));
  });

  router.delete('/:id', ...adminOnly, async (req, res) => {
    await events.delete(eventId(req.params.id));
    res.status(204).end();
  });

  return router;
}
