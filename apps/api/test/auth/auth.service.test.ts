import { beforeEach, describe, expect, it } from 'vitest';
import { AuthService } from '../../src/modules/auth/auth.service.js';
import {
  FakePasswordHasher,
  FakeTokenService,
  InMemoryUserRepository,
} from '../fakes/auth-fakes.js';

describe('AuthService', () => {
  let users: InMemoryUserRepository;
  let hasher: FakePasswordHasher;
  let auth: AuthService;

  beforeEach(() => {
    users = new InMemoryUserRepository();
    hasher = new FakePasswordHasher();
    auth = new AuthService(users, hasher, new FakeTokenService());
  });

  const alice = { name: 'Alice', email: 'alice@example.com', password: 'Sup3r-secret' };

  describe('register', () => {
    it('creates a USER and returns a token plus the public profile', async () => {
      const result = await auth.register(alice);

      expect(result.user).toEqual({
        id: expect.any(String),
        name: 'Alice',
        email: 'alice@example.com',
        role: 'USER',
        emailVerified: false,
        createdAt: expect.any(Date),
      });
      expect(result.token).toBe(`token:${result.user.id}:USER`);
    });

    it('stores a hash, never the plain password', async () => {
      await auth.register(alice);

      expect(users.users[0]?.passwordHash).toBe('hashed:Sup3r-secret');
    });

    it('never exposes the password hash in the result', async () => {
      const result = await auth.register(alice);

      expect(JSON.stringify(result)).not.toContain('hashed:');
    });

    it('normalises the email (trim + lower-case) so logins are case-insensitive', async () => {
      const result = await auth.register({ ...alice, email: '  Alice@Example.COM ' });

      expect(result.user.email).toBe('alice@example.com');
    });

    it('trims the name', async () => {
      const result = await auth.register({ ...alice, name: '  Alice  ' });

      expect(result.user.name).toBe('Alice');
    });

    it('rejects a duplicate email, whatever its case, with EMAIL_TAKEN', async () => {
      await auth.register(alice);

      await expect(auth.register({ ...alice, email: 'ALICE@example.com' })).rejects.toMatchObject({
        code: 'EMAIL_TAKEN',
        status: 409,
      });
      expect(users.users).toHaveLength(1);
    });
  });

  describe('login', () => {
    beforeEach(async () => {
      await auth.register(alice);
    });

    it('returns a token and the public profile for valid credentials', async () => {
      const result = await auth.login({ email: alice.email, password: alice.password });

      expect(result.user.email).toBe('alice@example.com');
      expect(result.token).toBe(`token:${result.user.id}:USER`);
      expect(JSON.stringify(result)).not.toContain('hashed:');
    });

    it('issues a long-lived token when the user asks to be remembered', async () => {
      const remembered = await auth.login({ ...alice, rememberMe: true });
      const normal = await auth.login({ email: alice.email, password: alice.password });

      expect(remembered.token).toBe(`token:${remembered.user.id}:USER:remember`);
      expect(normal.token).toBe(`token:${normal.user.id}:USER`);
    });

    it('accepts the email in any case', async () => {
      const result = await auth.login({ email: 'ALICE@EXAMPLE.com', password: alice.password });

      expect(result.user.email).toBe('alice@example.com');
    });

    it('rejects a wrong password with a generic UNAUTHENTICATED error', async () => {
      await expect(auth.login({ email: alice.email, password: 'wrong' })).rejects.toMatchObject({
        code: 'UNAUTHENTICATED',
        message: 'Invalid email or password',
      });
    });

    it('rejects an unknown email with the very same error (no user enumeration)', async () => {
      await expect(
        auth.login({ email: 'nobody@example.com', password: 'whatever' }),
      ).rejects.toMatchObject({ code: 'UNAUTHENTICATED', message: 'Invalid email or password' });
    });

    it('still checks a password for unknown emails, so response time does not leak existence', async () => {
      hasher.verifyCalls = 0;

      await auth.login({ email: 'nobody@example.com', password: 'x' }).catch(() => undefined);

      expect(hasher.verifyCalls).toBe(1);
    });
  });
});
