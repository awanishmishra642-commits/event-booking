import { Router, type CookieOptions, type Response } from 'express';
import { validateBody } from '../../shared/middleware/validate.js';
import { requireAuth, SESSION_COOKIE, sessionToken } from './auth.middleware.js';
import { loginSchema, registerSchema } from './auth.schemas.js';
import type { AuthResult, AuthService } from './auth.service.js';
import type { TokenService } from './auth.types.js';

export interface SessionCookieOptions {
  /** HTTPS only. On in production. */
  secure: boolean;
  /** How long a "remember me" cookie lasts; other logins end when the browser closes. */
  rememberMaxAgeMs: number;
}

/**
 * /api/auth: register, login, logout, and the current user. The session token goes in an
 * HttpOnly cookie for the browser, and in the body for API clients that send it as a
 * bearer token.
 */
export function authRouter(
  auth: AuthService,
  tokens: TokenService,
  cookie: SessionCookieOptions,
): Router {
  const router = Router();
  const base: CookieOptions = { httpOnly: true, sameSite: 'lax', secure: cookie.secure, path: '/' };
  const startSession = (res: Response, result: AuthResult, remember: boolean) =>
    res.cookie(SESSION_COOKIE, result.token, {
      ...base,
      ...(remember && { maxAge: cookie.rememberMaxAgeMs }),
    });

  router.post('/register', validateBody(registerSchema), async (req, res) => {
    const result = await auth.register(req.body);
    startSession(res, result, false).status(201).json(result);
  });

  router.post('/login', validateBody(loginSchema), async (req, res) => {
    const result = await auth.login(req.body);
    startSession(res, result, req.body.rememberMe === true).json(result);
  });

  /** Ends this session on the server and clears the cookie. Always succeeds. */
  router.post('/logout', async (req, res) => {
    const token = sessionToken(req);
    if (token) await tokens.revoke(token);
    res.clearCookie(SESSION_COOKIE, base).status(204).end();
  });

  router.get('/me', requireAuth(tokens), async (req, res) => {
    // requireAuth guarantees req.auth is set.
    res.json({ user: await auth.getProfile(req.auth!.userId) });
  });

  return router;
}
