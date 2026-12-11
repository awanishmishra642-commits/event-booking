import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { authRouter } from './modules/auth/auth.routes.js';
import type { AuthService } from './modules/auth/auth.service.js';
import type { TokenService } from './modules/auth/auth.types.js';
import { healthRouter } from './modules/health/health.routes.js';
import { logger } from './shared/logger.js';
import { errorHandler, notFound } from './shared/middleware/error-handler.js';
import { requestId } from './shared/middleware/request-id.js';

/** Everything the HTTP layer needs. Built for real in container.ts, with fakes in tests. */
export interface AppDependencies {
  authService: AuthService;
  tokenService: TokenService;
  corsOrigins: string[];
}

/**
 * Builds the Express app without starting a server, so tests can drive it with Supertest.
 * Middleware order matters: request id first (so logs carry it), error handler last.
 */
export function createApp({ authService, tokenService, corsOrigins }: AppDependencies): Express {
  const app = express();
  app.disable('x-powered-by');

  app.use(requestId);
  app.use(pinoHttp({ logger, genReqId: (_req, res) => String(res.getHeader('x-request-id')) }));
  app.use(helmet());
  app.use(cors({ origin: corsOrigins }));
  app.use(express.json({ limit: '100kb' }));

  app.use(healthRouter);
  app.use('/api/auth', authRouter(authService, tokenService));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
