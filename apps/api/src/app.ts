import cors from 'cors';
import express, { type Express } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { authRouter } from './modules/auth/auth.routes.js';
import type { AuthService } from './modules/auth/auth.service.js';
import type { TokenService } from './modules/auth/auth.types.js';
import { bookingsRouter } from './modules/bookings/booking.routes.js';
import type { BookingService } from './modules/bookings/booking.service.js';
import { eventsRouter } from './modules/events/event.routes.js';
import type { EventService } from './modules/events/event.service.js';
import { healthRouter } from './modules/health/health.routes.js';
import { AppError } from './shared/errors/app-error.js';
import { logger } from './shared/logger.js';
import { errorHandler, notFound } from './shared/middleware/error-handler.js';
import { requestId } from './shared/middleware/request-id.js';

/** Everything the HTTP layer needs. Built for real in container.ts, with fakes in tests. */
export interface AppDependencies {
  authService: AuthService;
  eventService: EventService;
  bookingService: BookingService;
  tokenService: TokenService;
  corsOrigins: string[];
  /** Per-IP limit for login/register, to slow down password guessing. */
  authRateLimit: { windowMs: number; limit: number };
  /** Set in production behind a proxy (Render, Railway) so req.ip is the real client IP. */
  trustProxy?: boolean;
}

/**
 * Builds the Express app without starting a server, so tests can drive it with Supertest.
 * Middleware order matters: request id first (so logs carry it), error handler last.
 */
export function createApp({
  authService,
  eventService,
  bookingService,
  tokenService,
  corsOrigins,
  authRateLimit,
  trustProxy = false,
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

  app.use(requestId);
  app.use(pinoHttp({ logger, genReqId: (_req, res) => String(res.getHeader('x-request-id')) }));
  app.use(helmet());
  app.use(cors({ origin: corsOrigins }));
  app.use(express.json({ limit: '100kb' }));

  app.use(healthRouter);
  // Only the credential endpoints are limited; /me is called on every page load.
  app.use(['/api/auth/login', '/api/auth/register'], authLimiter);
  app.use('/api/auth', authRouter(authService, tokenService));
  // Booking routes span /api/events/:id/book and /api/bookings, so they mount at /api.
  app.use('/api', bookingsRouter(bookingService, tokenService));
  app.use('/api/events', eventsRouter(eventService, tokenService));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
