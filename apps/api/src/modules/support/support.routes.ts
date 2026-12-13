import { pagingQuery } from '../../shared/paging.js';
import { Router } from 'express';
import { parseIdOr404, parseOrThrow, validateBody } from '../../shared/middleware/validate.js';
import { requireAuth, requireRole } from '../auth/auth.middleware.js';
import type { TokenService } from '../auth/auth.types.js';
import {
  bookRequestSchema,
  createSupportRequestSchema,
  feedbackSchema,
  listSupportRequestsQuery,
  sendMessageSchema,
} from './support.schemas.js';
import type { SupportService } from './support.service.js';

const requestId = (raw: string | undefined) => parseIdOr404(raw, 'Support request not found');

/**
 * /api/support/requests
 * - any logged-in customer: POST / (ask), GET /mine, POST /:id/messages on their own,
 *   POST /:id/feedback once support resolves it
 * - SUPPORT and ADMIN staff: GET / (inbox), POST /:id/messages, /:id/resolve, /:id/book
 */
export function supportRouter(support: SupportService, tokens: TokenService): Router {
  const router = Router();
  const staffOnly = requireRole('SUPPORT', 'ADMIN');
  router.use(requireAuth(tokens));

  router.post('/', validateBody(createSupportRequestSchema), async (req, res) => {
    res.status(201).json(await support.create(req.auth!.userId, req.body));
  });

  router.get('/mine', async (req, res) => {
    res.json(await support.listMine(req.auth!.userId, parseOrThrow(pagingQuery, req.query)));
  });

  router.get('/', staffOnly, async (req, res) => {
    const { status, ...paging } = parseOrThrow(listSupportRequestsQuery, req.query);
    res.json(await support.inbox(status, paging));
  });

  router.post('/:id/messages', validateBody(sendMessageSchema), async (req, res) => {
    const { userId, role } = req.auth!;
    const actor = { userId, staff: role === 'SUPPORT' || role === 'ADMIN' };
    res.status(201).json(await support.sendMessage(actor, requestId(req.params.id), req.body.body));
  });

  router.post('/:id/resolve', staffOnly, async (req, res) => {
    res.json(await support.resolve(req.auth!.userId, requestId(req.params.id)));
  });

  router.post('/:id/feedback', validateBody(feedbackSchema), async (req, res) => {
    res.json(await support.feedback(req.auth!.userId, requestId(req.params.id), req.body));
  });

  router.post('/:id/book', staffOnly, validateBody(bookRequestSchema), async (req, res) => {
    res.json(await support.book(req.auth!.userId, requestId(req.params.id), req.body));
  });

  return router;
}
