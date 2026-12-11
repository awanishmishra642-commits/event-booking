import { Router } from 'express';
import { validateBody } from '../../shared/middleware/validate.js';
import { loginSchema, registerSchema } from './auth.schemas.js';
import type { AuthService } from './auth.service.js';

/** POST /api/auth/register and /api/auth/login. Controllers stay thin: validate, delegate, respond. */
export function authRouter(auth: AuthService): Router {
  const router = Router();

  router.post('/register', validateBody(registerSchema), async (req, res) => {
    res.status(201).json(await auth.register(req.body));
  });

  router.post('/login', validateBody(loginSchema), async (req, res) => {
    res.json(await auth.login(req.body));
  });

  return router;
}
