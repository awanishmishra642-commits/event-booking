import { afterAll, beforeEach, describe } from 'vitest';
import { createPrismaClient } from '../../src/shared/db/prisma.js';

const url = process.env.TEST_DATABASE_URL;

/** `describe` that only runs when a real test database is configured. */
export const describeWithDb = describe.skipIf(!url);

/**
 * One Prisma client per test file against the test database, with every table
 * emptied before each test so tests never depend on each other's data.
 */
export function useTestDatabase() {
  const prisma = createPrismaClient(url ?? 'postgresql://unused');

  beforeEach(async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE email_tokens, sessions, support_messages, support_requests, bookings, events, users RESTART IDENTITY CASCADE',
    );
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  return prisma;
}
