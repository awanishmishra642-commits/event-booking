import { Router } from 'express';
import { parseIdOr404, validateBody } from '../../shared/middleware/validate.js';
import { requireAuth, requireRole } from '../auth/auth.middleware.js';
import { registerSchema } from '../auth/auth.schemas.js';
import type { AuthService } from '../auth/auth.service.js';
import type { TokenService } from '../auth/auth.types.js';

/** /api/admin/staff: admins create and list support staff. */
export function staffRouter(auth: AuthService, tokens: TokenService): Router {
  const router = Router();
  router.use(requireAuth(tokens), requireRole('ADMIN'));

  router.get('/', async (_req, res) => {
    res.json({ data: await auth.listStaff() });
  });

  router.post('/', validateBody(registerSchema), async (req, res) => {
    res.status(201).json(await auth.createSupportAgent(req.body));
  });

  router.delete('/:id', async (req, res) => {
    await auth.removeSupportAgent(parseIdOr404(req.params.id, 'Support agent not found'));
    res.status(204).end();
  });

  return router;
}
