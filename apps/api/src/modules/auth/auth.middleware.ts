import type { RequestHandler } from 'express';
import { AppError } from '../../shared/errors/app-error.js';
import type { Role, TokenService } from './auth.types.js';

const BEARER = /^Bearer\s+(\S+)$/i;

/** Verifies `Authorization: Bearer <token>` and puts `{ userId, role }` on `req.auth`. */
export function requireAuth(tokens: TokenService): RequestHandler {
  return async (req, _res, next) => {
    const token = BEARER.exec(req.get('authorization') ?? '')?.[1];
    if (!token) {
      throw new AppError('UNAUTHENTICATED', 'Missing or malformed Authorization header');
    }
    req.auth = await tokens.verify(token);
    next();
  };
}

/** Allows only the given role. Must follow requireAuth; fails closed (401) if it doesn't. */
/** Allows the request when the user has any of `roles`, e.g. requireRole('ADMIN', 'SUPPORT'). */
export function requireRole(...roles: [Role, ...Role[]]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) throw new AppError('UNAUTHENTICATED', 'Authentication required');
    if (!roles.includes(req.auth.role)) {
      throw new AppError('FORBIDDEN', `Requires ${roles.join(' or ')} role`);
    }
    next();
  };
}
