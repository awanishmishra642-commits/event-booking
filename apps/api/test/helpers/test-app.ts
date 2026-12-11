import { createApp } from '../../src/app.js';
import { AuthService } from '../../src/modules/auth/auth.service.js';
import {
  FakePasswordHasher,
  FakeTokenService,
  InMemoryUserRepository,
} from '../fakes/auth-fakes.js';

/**
 * Wires the real app with in-memory fakes, for fast HTTP-level tests.
 * Returns the fakes too, so tests can arrange state (e.g. seed an admin).
 */
export function buildTestApp() {
  const users = new InMemoryUserRepository();
  const tokens = new FakeTokenService();
  const authService = new AuthService(users, new FakePasswordHasher(), tokens);

  const app = createApp({
    authService,
    tokenService: tokens,
    corsOrigins: ['http://localhost:5173'],
  });
  return { app, users, tokens, authService };
}
