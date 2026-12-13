import type { Request, RequestHandler } from 'express';
import { AppError } from '../../shared/errors/app-error.js';
import type { Role, TokenService } from './auth.types.js';

const BEARER = /^Bearer\s+(\S+)$/i;
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** The browser's session cookie: HttpOnly, so page scripts can never read it. */
export const SESSION_COOKIE = 'stubly_session';

export const bearerToken = (req: Request) => BEARER.exec(req.get('authorization') ?? '')?.[1];

export function cookieToken(req: Request): string | undefined {
  for (const part of (req.get('cookie') ?? '').split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === SESSION_COOKIE && value.length) return decodeURIComponent(value.join('='));
  }
  return undefined;
}

/** The session token: an `Authorization: Bearer` header (API clients) or the cookie (browser). */
export const sessionToken = (req: Request) => bearerToken(req) ?? cookieToken(req);

/** Verifies the session and puts `{ userId, role }` on `req.auth`. */
export function requireAuth(tokens: TokenService): RequestHandler {
  return async (req, _res, next) => {
    if (req.auth) return next(); // already verified earlier in this request
    const token = sessionToken(req);
    if (!token) throw new AppError('UNAUTHENTICATED', 'Please log in');
    req.auth = await tokens.verify(token);
    next();
  };
}

/** Like requireAuth, but lets anonymous visitors through (public pages that know who you are). */
export function optionalAuth(tokens: TokenService): RequestHandler {
  return async (req, _res, next) => {
    const token = sessionToken(req);
    if (token) req.auth = await tokens.verify(token).catch(() => undefined);
    next();
  };
}

function originOf(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).origin;
  } catch {
    return undefined;
  }
}

/**
 * CSRF protection. Browsers attach cookies to cross-site requests, so a write that is
 * authenticated by the cookie must come from our own pages: its Origin (or Referer) must
 * be this site or an allowed origin. SameSite=Lax already stops most of these; this is the
 * second lock. Bearer tokens are never sent automatically, so they need no check.
 */
export function sameOriginWrites(allowedOrigins: string[]): RequestHandler {
  return (req, _res, next) => {
    if (SAFE_METHODS.has(req.method) || bearerToken(req) || !cookieToken(req)) return next();
    const origin = req.get('origin') ?? originOf(req.get('referer'));
    const self = `${req.protocol}://${req.get('host')}`;
    if (origin && (origin === self || allowedOrigins.includes(origin))) return next();
    throw new AppError('FORBIDDEN', 'Cross-site request blocked');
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
