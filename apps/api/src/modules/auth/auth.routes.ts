import { Router } from 'express';
import { validateBody } from '../../shared/middleware/validate.js';
import { requireAuth } from './auth.middleware.js';
import { loginSchema, registerSchema } from './auth.schemas.js';
import type { AuthService } from './auth.service.js';
import type { TokenService } from './auth.types.js';

/** /api/auth: register, login, and the current user. Controllers stay thin: validate, delegate, respond. */
export function authRouter(auth: AuthService, tokens: TokenService): Router {
  const router = Router();

  router.post('/register', validateBody(registerSchema), async (req, res) => {
    res.status(201).json(await auth.register(req.body));
  });

  router.post('/login', validateBody(loginSchema), async (req, res) => {
    res.json(await auth.login(req.body));
  });

  router.get('/me', requireAuth(tokens), async (req, res) => {
    // requireAuth guarantees req.auth is set.
    res.json({ user: await auth.getProfile(req.auth!.userId) });
  });

  return router;
}
