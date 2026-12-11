import { beforeEach, describe, expect, it } from 'vitest';
import { ensureAdmin } from '../../src/modules/users/ensure-admin.js';
import { FakePasswordHasher, InMemoryUserRepository } from '../fakes/auth-fakes.js';

describe('ensureAdmin', () => {
  let users: InMemoryUserRepository;
  const hasher = new FakePasswordHasher();
  const input = { name: 'Admin', email: ' Admin@Example.com ', password: 'Adm1n-password' };

  beforeEach(() => {
    users = new InMemoryUserRepository();
  });

  it('creates an ADMIN with a normalised email and hashed password', async () => {
    const outcome = await ensureAdmin(users, hasher, input);

    expect(outcome).toBe('created');
    expect(users.users).toEqual([
      expect.objectContaining({
        email: 'admin@example.com',
        role: 'ADMIN',
        passwordHash: 'hashed:Adm1n-password',
      }),
    ]);
  });

  it('is idempotent: running it twice keeps one admin', async () => {
    await ensureAdmin(users, hasher, input);

    const outcome = await ensureAdmin(users, hasher, input);

    expect(outcome).toBe('already-exists');
    expect(users.users).toHaveLength(1);
  });

  it('refuses to silently promote an existing USER with that email', async () => {
    await users.create({
      name: 'Mallory',
      email: 'admin@example.com',
      passwordHash: 'x',
      role: 'USER',
    });

    await expect(ensureAdmin(users, hasher, input)).rejects.toThrow(/already registered as USER/);
  });

  it('rejects a weak admin password', async () => {
    await expect(ensureAdmin(users, hasher, { ...input, password: 'short' })).rejects.toThrow(
      /at least 8 characters/,
    );
    expect(users.users).toHaveLength(0);
  });
});
