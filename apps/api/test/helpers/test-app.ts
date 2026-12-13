import { createApp, type AppDependencies } from '../../src/app.js';
import { AuthService } from '../../src/modules/auth/auth.service.js';
import { BookingService } from '../../src/modules/bookings/booking.service.js';
import { EventService } from '../../src/modules/events/event.service.js';
import { GeoService } from '../../src/modules/locale/geo.service.js';
import { RatesService } from '../../src/modules/locale/rates.service.js';
import {
  FakePasswordHasher,
  FakeTokenService,
  InMemoryUserRepository,
} from '../fakes/auth-fakes.js';
import { AccountService } from '../../src/modules/account/account.service.js';
import { EmailNotifications } from '../../src/modules/account/notifications.js';
import { InMemoryEmailTokenRepository, RecordingMailer } from '../fakes/account-fakes.js';
import { InMemoryBookingRepository } from '../fakes/booking-fakes.js';
import { InMemoryEventRepository } from '../fakes/event-fakes.js';
import { InMemoryStore } from '../fakes/in-memory-store.js';
import { InMemorySupportRequestRepository } from '../fakes/support-fakes.js';
import { SupportService } from '../../src/modules/support/support.service.js';
import { FixedClock } from './fixed-clock.js';

/** "Now" inside HTTP tests. Events must start after this. */
export const TEST_NOW = new Date('2030-01-01T12:00:00Z');

/** Ready-made Authorization headers understood by FakeTokenService. */
export const AS_ADMIN = { Authorization: 'Bearer token:admin-1:ADMIN' };
export const AS_USER = { Authorization: 'Bearer token:user-1:USER' };
export const AS_OTHER_USER = { Authorization: 'Bearer token:user-2:USER' };

/**
 * Wires the real app with in-memory fakes, for fast HTTP-level tests.
 * Returns the fakes too, so tests can arrange state (e.g. seed an admin).
 * The auth rate limit is generous by default so it never interferes with unrelated tests.
 */
export function buildTestApp(overrides: Partial<AppDependencies> = {}) {
  const clock = new FixedClock(TEST_NOW);
  const users = new InMemoryUserRepository();
  const store = new InMemoryStore();
  const events = new InMemoryEventRepository(store);
  const bookings = new InMemoryBookingRepository(store);
  const tokens = new FakeTokenService();
  const hasher = new FakePasswordHasher();
  const mailer = new RecordingMailer();
  const appUrl = 'http://localhost:5173';
  const accountService = new AccountService(
    users,
    new InMemoryEmailTokenRepository(),
    tokens,
    hasher,
    mailer,
    clock,
    appUrl,
  );
  const authService = new AuthService(users, hasher, tokens, accountService);
  // Who asked comes from the registered users, as the real join on users would show it.
  const supportRequests = new InMemorySupportRequestRepository(store, (id) =>
    users.users.find((u) => u.id === id),
  );
  const notifications = new EmailNotifications(mailer, users, events, supportRequests, appUrl);
  const eventService = new EventService(events, clock);
  const bookingService = new BookingService(bookings, clock, notifications);
  const supportService = new SupportService(
    supportRequests,
    events,
    users,
    bookingService,
    clock,
    notifications,
  );
  // Offline by default: no visitor is located, and only rupees are offered.
  const geoService = new GeoService({ lookup: async () => null }, clock);
  const ratesService = new RatesService(
    {
      latest: async () => {
        throw new Error('offline');
      },
    },
    clock,
  );

  const app = createApp({
    authService,
    eventService,
    bookingService,
    geoService,
    ratesService,
    supportService,
    accountService,
    tokenService: tokens,
    corsOrigins: ['http://localhost:5173'],
    authRateLimit: { windowMs: 60_000, limit: 1_000 },
    actionRateLimit: { windowMs: 60_000, limit: 1_000 },
    supportRequestRateLimit: { windowMs: 60_000, limit: 1_000 },
    ...overrides,
  });
  return { app, clock, users, events, bookings, tokens, mailer, authService, eventService };
}
