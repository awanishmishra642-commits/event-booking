import type { AppDependencies } from './app.js';
import type { Config } from './config/env.js';
import { AuthService } from './modules/auth/auth.service.js';
import { BcryptPasswordHasher } from './modules/auth/bcrypt-password-hasher.js';
import { JwtTokenService } from './modules/auth/jwt-token-service.js';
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
  const tokenService = new JwtTokenService({
    secret: config.jwtSecret,
    expiresIn: config.jwtExpiresIn,
    rememberExpiresIn: config.jwtRememberExpiresIn,
    clock: systemClock,
  });
  const userRepository = new PrismaUserRepository(db);
  const authService = new AuthService(
    userRepository,
    new BcryptPasswordHasher(config.bcryptRounds),
    tokenService,
  );

  const eventRepository = new PrismaEventRepository(db);
  const eventService = new EventService(eventRepository, systemClock);
  const bookingService = new BookingService(new PrismaBookingRepository(db), systemClock);
  const supportService = new SupportService(
    new PrismaSupportRequestRepository(db),
    eventRepository,
    userRepository,
    bookingService,
    systemClock,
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
      tokenService,
      corsOrigins: config.corsOrigins,
      authRateLimit: config.authRateLimit,
      trustProxy: config.nodeEnv === 'production',
      webDistDir: config.webDistDir,
    },
  };
}
