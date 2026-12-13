import { expect, it } from 'vitest';
import { PrismaUserRepository } from '../../src/modules/users/prisma-user.repository.js';
import { describeWithDb, useTestDatabase } from './db.js';

describeWithDb('PrismaUserRepository (PostgreSQL)', () => {
  const prisma = useTestDatabase();
  const repo = new PrismaUserRepository(prisma);

  const newUser = {
    name: 'Alice',
    email: 'alice@example.com',
    passwordHash: 'hash',
    role: 'USER' as const,
  };

  it('creates a user and finds it by email and by id', async () => {
    const created = await repo.create(newUser);

    expect(created).toEqual({
      ...newUser,
      id: expect.any(String),
      emailVerifiedAt: null,
      createdAt: expect.any(Date),
    });
    await expect(repo.findByEmail('alice@example.com')).resolves.toEqual(created);
    await expect(repo.findById(created.id)).resolves.toEqual(created);
  });

  it('returns null for unknown users', async () => {
    await expect(repo.findByEmail('nobody@example.com')).resolves.toBeNull();
    await expect(repo.findById('00000000-0000-0000-0000-000000000000')).resolves.toBeNull();
  });

  it('maps the unique-email violation to EMAIL_TAKEN (race-safe duplicate check)', async () => {
    await repo.create(newUser);

    await expect(repo.create(newUser)).rejects.toMatchObject({ code: 'EMAIL_TAKEN', status: 409 });
  });

  it('stores ADMIN users created by the seed', async () => {
    const admin = await repo.create({ ...newUser, email: 'admin@example.com', role: 'ADMIN' });

    expect(admin.role).toBe('ADMIN');
  });

  it('lists users with given roles, by name (the staff list)', async () => {
    await repo.create(newUser);
    const zoe = await repo.create({
      ...newUser,
      name: 'Zoe',
      email: 'z@example.com',
      role: 'SUPPORT',
    });
    const ada = await repo.create({
      ...newUser,
      name: 'Ada',
      email: 'a@example.com',
      role: 'ADMIN',
    });

    await expect(repo.listByRoles(['ADMIN', 'SUPPORT'])).resolves.toEqual([ada, zoe]);
  });
});
