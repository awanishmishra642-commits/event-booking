import { Router } from 'express';
import { parseIdOr404, parseOrThrow, validateBody } from '../../shared/middleware/validate.js';
import { requireAuth, requireRole } from '../auth/auth.middleware.js';
import type { TokenService } from '../auth/auth.types.js';
import {
  createSupportRequestSchema,
  listSupportRequestsQuery,
  updateSupportRequestSchema,
} from './support.schemas.js';
import type { SupportService } from './support.service.js';

/**
 * /api/support/requests: any logged-in customer asks (POST) and sees their own (GET /mine);
 * SUPPORT and ADMIN staff get the inbox (GET) and reply or resolve (PATCH /:id).
 */
export function supportRouter(support: SupportService, tokens: TokenService): Router {
  const router = Router();
  const staffOnly = requireRole('SUPPORT', 'ADMIN');
  router.use(requireAuth(tokens));

  router.post('/', validateBody(createSupportRequestSchema), async (req, res) => {
    res.status(201).json(await support.create(req.auth!.userId, req.body));
  });

  router.get('/mine', async (req, res) => {
    res.json({ data: await support.listMine(req.auth!.userId) });
  });

  router.get('/', staffOnly, async (req, res) => {
    const { status } = parseOrThrow(listSupportRequestsQuery, req.query);
    res.json({ data: await support.inbox(status) });
  });

  router.patch('/:id', staffOnly, validateBody(updateSupportRequestSchema), async (req, res) => {
    const id = parseIdOr404(req.params.id, 'Support request not found');
    res.json(await support.update(id, req.auth!.userId, req.body));
  });

  return router;
}
