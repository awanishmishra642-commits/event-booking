import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { AppError } from '../../shared/errors/app-error.js';
import { parseOrThrow, validateBody } from '../../shared/middleware/validate.js';
import { requireAuth, requireRole } from '../auth/auth.middleware.js';
import type { TokenService } from '../auth/auth.types.js';
import { createEventSchema, searchEventsSchema, updateEventSchema } from './event.schemas.js';
import type { EventService } from './event.service.js';

const uuid = z.uuid();

/** A malformed id can't match any event, so it is a 404, not a database error. */
function eventId(raw: string): string {
  if (!uuid.safeParse(raw).success) throw new AppError('NOT_FOUND', 'Event not found');
  return raw;
}

/** /api/events. All routes need a logged-in user; writes need ADMIN. */
export function eventsRouter(events: EventService, tokens: TokenService): Router {
  const router = Router();
  const adminOnly = requireRole('ADMIN');
  router.use(requireAuth(tokens));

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

  router.post('/', adminOnly, validateBody(createEventSchema), async (req, res) => {
    res.status(201).json(await events.create(req.body));
  });

  router.put('/:id', adminOnly, validateBody(updateEventSchema), async (req, res) => {
    res.json(await events.update(eventId(req.params.id), req.body));
  });

  router.delete('/:id', adminOnly, async (req, res) => {
    await events.delete(eventId(req.params.id));
    res.status(204).end();
  });

  return router;
}
