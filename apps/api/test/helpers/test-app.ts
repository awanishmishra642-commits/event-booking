import { createApp, type AppDependencies } from '../../src/app.js';
import { AuthService } from '../../src/modules/auth/auth.service.js';
import {
  FakePasswordHasher,
  FakeTokenService,
  InMemoryUserRepository,
} from '../fakes/auth-fakes.js';

/**
 * Wires the real app with in-memory fakes, for fast HTTP-level tests.
 * Returns the fakes too, so tests can arrange state (e.g. seed an admin).
 * The auth rate limit is generous by default so it never interferes with unrelated tests.
 */
export function buildTestApp(overrides: Partial<AppDependencies> = {}) {
  const users = new InMemoryUserRepository();
  const tokens = new FakeTokenService();
  const authService = new AuthService(users, new FakePasswordHasher(), tokens);

  const app = createApp({
    authService,
    tokenService: tokens,
    corsOrigins: ['http://localhost:5173'],
    authRateLimit: { windowMs: 60_000, limit: 1_000 },
    ...overrides,
  });
  return { app, users, tokens, authService };
}
