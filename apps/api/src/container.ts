import type { AppDependencies } from './app.js';
import type { Config } from './config/env.js';
import { AccountService } from './modules/account/account.service.js';
import { LogMailer, ResendMailer } from './modules/account/mailer.js';
import { EmailNotifications } from './modules/account/notifications.js';
import { PrismaEmailTokenRepository } from './modules/account/prisma-email-token.repository.js';
import { AuthService } from './modules/auth/auth.service.js';
import { logger } from './shared/logger.js';
import { BcryptPasswordHasher } from './modules/auth/bcrypt-password-hasher.js';
import { PrismaSessionRepository } from './modules/auth/prisma-session.repository.js';
import { durationMs, SessionTokenService } from './modules/auth/session-token-service.js';
import { BookingService } from './modules/bookings/booking.service.js';
import { PrismaBookingRepository } from './modules/bookings/prisma-booking.repository.js';
import { EventService } from './modules/events/event.service.js';
import { GeoService } from './modules/locale/geo.service.js';
import { IpapiGeoLookup, OpenErApiRates } from './modules/locale/http-adapters.js';
import { RatesService } from './modules/locale/rates.service.js';
import { PrismaEventRepository } from './modules/events/prisma-event.repository.js';
import { PrismaSupportRequestRepository } from './modules/support/prisma-support.repository.js';
import { SupportService } from './modules/support/support.service.js';
import { PrismaUserRepository } from './modules/users/prisma-user.repository.js';
import { systemClock } from './shared/clock.js';
import { createPrismaClient, type Database } from './shared/db/prisma.js';

/**
 * Composition root: the only place that chooses concrete implementations.
 * Everything else depends on interfaces, which is what lets tests swap in fakes.
 */
export function buildContainer(config: Config): { deps: AppDependencies; db: Database } {
  const db = createPrismaClient(config.databaseUrl);
  const tokenService = new SessionTokenService(new PrismaSessionRepository(db), systemClock, {
    ttl: config.sessionTtl,
    rememberTtl: config.sessionRememberTtl,
  });
  const userRepository = new PrismaUserRepository(db);
  const hasher = new BcryptPasswordHasher(config.bcryptRounds);
  const mailer = config.mail.apiKey
    ? new ResendMailer({ apiKey: config.mail.apiKey, from: config.mail.from })
    : new LogMailer(logger, config.nodeEnv !== 'production');
  const accountService = new AccountService(
    userRepository,
    new PrismaEmailTokenRepository(db),
    tokenService,
    hasher,
    mailer,
    systemClock,
    config.appUrl,
    logger,
  );
  const authService = new AuthService(userRepository, hasher, tokenService, accountService);

  const eventRepository = new PrismaEventRepository(db);
  const supportRepository = new PrismaSupportRequestRepository(db);
  const notifications = new EmailNotifications(
    mailer,
    userRepository,
    eventRepository,
    supportRepository,
    config.appUrl,
    logger,
  );
  const eventService = new EventService(eventRepository, systemClock);
  const bookingService = new BookingService(
    new PrismaBookingRepository(db),
    systemClock,
    notifications,
  );
  const supportService = new SupportService(
    supportRepository,
    eventRepository,
    userRepository,
    bookingService,
    systemClock,
    notifications,
  );
  const geoService = new GeoService(new IpapiGeoLookup(), systemClock);
  const ratesService = new RatesService(new OpenErApiRates(), systemClock);

  return {
    db,
    deps: {
      authService,
      eventService,
      bookingService,
      geoService,
      ratesService,
      supportService,
      accountService,
      tokenService,
      corsOrigins: config.corsOrigins,
      authRateLimit: config.authRateLimit,
      actionRateLimit: config.actionRateLimit,
      supportRequestRateLimit: config.supportRequestRateLimit,
      requireVerifiedEmail: config.requireVerifiedEmail,
      healthCheck: () => db.$queryRaw`SELECT 1`,
      trustProxy: config.nodeEnv === 'production',
      webDistDir: config.webDistDir,
      sessionCookie: {
        secure: config.secureCookies,
        rememberMaxAgeMs: durationMs(config.sessionRememberTtl),
      },
    },
  };
}
