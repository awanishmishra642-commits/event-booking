import { Router } from 'express';
import { validateBody } from '../../shared/middleware/validate.js';
import { requireAuth } from '../auth/auth.middleware.js';
import type { TokenService } from '../auth/auth.types.js';
import type { AccountService } from './account.service.js';
import { forgotPasswordSchema, resetPasswordSchema, verifyEmailSchema } from './account.schemas.js';

/** /api/auth: confirming an email address and resetting a forgotten password. */
export function accountRouter(account: AccountService, tokens: TokenService): Router {
  const router = Router();

  router.post('/verify-email', validateBody(verifyEmailSchema), async (req, res) => {
    res.json({ user: await account.verifyEmail(req.body.token) });
  });

  router.post('/resend-verification', requireAuth(tokens), async (req, res) => {
    void account.sendVerification(req.auth!.userId);
    res.status(202).end();
  });

  // Answers at once and the same for every address: no timing or wording gives away
  // whether an account exists.
  router.post('/forgot-password', validateBody(forgotPasswordSchema), async (req, res) => {
    void account.requestPasswordReset(req.body.email);
    res.status(202).end();
  });

  router.post('/reset-password', validateBody(resetPasswordSchema), async (req, res) => {
    await account.resetPassword(req.body.token, req.body.password);
    res.status(204).end();
  });

  return router;
}
