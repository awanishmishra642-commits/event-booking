import path from 'node:path';
import cors from 'cors';
import express, {
  type Express,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
  type Router,
} from 'express';
import { accountRouter } from './modules/account/account.routes.js';
import type { AccountService } from './modules/account/account.service.js';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { requireAuth, sameOriginWrites } from './modules/auth/auth.middleware.js';
import { authRouter, type SessionCookieOptions } from './modules/auth/auth.routes.js';
import type { AuthService } from './modules/auth/auth.service.js';
import type { TokenService } from './modules/auth/auth.types.js';
import { bookingsRouter } from './modules/bookings/booking.routes.js';
import type { BookingService } from './modules/bookings/booking.service.js';
import { eventsRouter } from './modules/events/event.routes.js';
import type { EventService } from './modules/events/event.service.js';
import { healthRouter, type HealthCheck } from './modules/health/health.routes.js';
import type { GeoService } from './modules/locale/geo.service.js';
import { localeRouter } from './modules/locale/locale.routes.js';
import type { RatesService } from './modules/locale/rates.service.js';
import { supportRouter } from './modules/support/support.routes.js';
import type { SupportService } from './modules/support/support.service.js';
import { staffRouter } from './modules/users/staff.routes.js';
import { AppError } from './shared/errors/app-error.js';
import { logger } from './shared/logger.js';
import { errorHandler, notFound } from './shared/middleware/error-handler.js';
import { requestId } from './shared/middleware/request-id.js';

export interface RateLimit {
  windowMs: number;
  limit: number;
}

/** Everything the HTTP layer needs. Built for real in container.ts, with fakes in tests. */
export interface AppDependencies {
  authService: AuthService;
  eventService: EventService;
  bookingService: BookingService;
  geoService: GeoService;
  ratesService: RatesService;
  supportService: SupportService;
  accountService: AccountService;
  tokenService: TokenService;
  corsOrigins: string[];
  /** Per-IP limit for login/register, to slow down password guessing. */
  authRateLimit: RateLimit;
  /** Per-customer limit on bookings, cancellations, support messages and feedback. */
  actionRateLimit?: RateLimit;
  /** Per-customer limit on opening support requests. */
  supportRequestRateLimit?: RateLimit;
  /** Set in production behind a proxy (Render, Railway) so req.ip is the real client IP. */
  trustProxy?: boolean;
  /** Built web app folder. When set, this one service also serves the SPA (same origin). */
  webDistDir?: string;
  /** Checks the database for GET /health; resolves when it answers. */
  healthCheck?: HealthCheck;
  /** Customers must confirm their email before booking or contacting support. */
  requireVerifiedEmail?: boolean;
  /** Session cookie settings; defaults suit local development (not Secure, 30-day remember). */
  sessionCookie?: SessionCookieOptions;
}

/**
 * Serves the built React app. Hashed assets are cached for a year (a new build gives
 * them new names); index.html is revalidated every time, and answers every other GET
 * outside /api so client-side routes work on reload.
 */
function webApp(distDir: string): Router {
  const dir = path.resolve(distDir);
  const router = express.Router();
  router.use(
    '/assets',
    express.static(path.join(dir, 'assets'), { immutable: true, maxAge: '1y' }),
  );
  router.use(express.static(dir, { index: false }));
  router.get(/^\/(?!api\/|api$|assets\/).*/, (_req, res) => {
    res.set('Cache-Control', 'no-cache').sendFile(path.join(dir, 'index.html'));
  });
  return router;
}

/**
 * Builds the Express app without starting a server, so tests can drive it with Supertest.
 * Middleware order matters: request id first (so logs carry it), error handler last.
 */
export function createApp({
  authService,
  eventService,
  bookingService,
  geoService,
  ratesService,
  supportService,
  accountService,
  tokenService,
  corsOrigins,
  authRateLimit,
  trustProxy = false,
  webDistDir,
  sessionCookie = { secure: false, rememberMaxAgeMs: 30 * 86_400_000 },
  actionRateLimit = { windowMs: 10 * 60_000, limit: 30 },
  supportRequestRateLimit = { windowMs: 60 * 60_000, limit: 5 },
  requireVerifiedEmail = false,
  healthCheck = async () => undefined,
}: AppDependencies): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxy ? 1 : false);

  const authLimiter = rateLimit({
    ...authRateLimit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new AppError('RATE_LIMITED', 'Too many attempts, please try again later'));
    },
  });

  const rateLimited: (req: Request, res: Response, next: NextFunction) => void = (
    _req,
    _res,
    next,
  ) => next(new AppError('RATE_LIMITED', 'Too many requests. Please wait a little and try again.'));
  /** Counted per customer account (staff are never limited), so one person can't hog a shared IP's allowance. */
  const perCustomer = (limits: RateLimit) =>
    rateLimit({
      ...limits,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      keyGenerator: (req) => `user:${req.auth!.userId}`,
      skip: (req) => req.auth?.role !== 'USER',
      handler: rateLimited,
    });

  app.use(requestId);
  app.use(pinoHttp({ logger, genReqId: (_req, res) => String(res.getHeader('x-request-id')) }));
  app.use(helmet());
  app.use(cors({ origin: corsOrigins }));
  app.use(express.json({ limit: '100kb' }));
  app.use('/api', sameOriginWrites(corsOrigins));

  app.use(healthRouter(healthCheck));
  // Abuse limits on customer actions. requireAuth runs first so the limit is per account;
  // the routers below reuse the verified session.
  const signedIn = requireAuth(tokenService);
  /** Customers with an unconfirmed email can browse but not book or open requests. */
  const verifiedCustomer: RequestHandler = async (req, _res, next) => {
    if (requireVerifiedEmail && req.auth?.role === 'USER') {
      const user = await authService.getProfile(req.auth.userId);
      if (!user.emailVerified) {
        throw new AppError(
          'EMAIL_NOT_VERIFIED',
          'Please confirm your email address first. We sent you a link.',
        );
      }
    }
    next();
  };
  app.post('/api/events/:id/book', signedIn, verifiedCustomer);
  app.post(
    [
      '/api/events/:id/book',
      '/api/bookings/:id/cancel',
      '/api/support/requests/:id/messages',
      '/api/support/requests/:id/feedback',
    ],
    signedIn,
    perCustomer(actionRateLimit),
  );
  app.post(
    '/api/support/requests',
    signedIn,
    verifiedCustomer,
    perCustomer(supportRequestRateLimit),
  );
  // Only the credential endpoints are limited; /me is called on every page load.
  app.use(
    [
      '/api/auth/login',
      '/api/auth/register',
      '/api/auth/forgot-password',
      '/api/auth/reset-password',
    ],
    authLimiter,
  );
  app.use('/api/auth', accountRouter(accountService, tokenService));
  app.use('/api/auth', authRouter(authService, tokenService, sessionCookie));
  // Booking routes span /api/events/:id/book and /api/bookings, so they mount at /api.
  app.use('/api', bookingsRouter(bookingService, tokenService));
  app.use('/api/events', eventsRouter(eventService, tokenService));
  app.use('/api', localeRouter(geoService, ratesService));
  app.use('/api/admin/staff', staffRouter(authService, tokenService));
  app.use('/api/support/requests', supportRouter(supportService, tokenService));
  if (webDistDir) app.use(webApp(webDistDir));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
