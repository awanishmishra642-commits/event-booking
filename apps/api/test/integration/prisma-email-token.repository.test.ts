import { randomUUID } from 'node:crypto';
import { PrismaEmailTokenRepository } from '../../src/modules/account/prisma-email-token.repository.js';
import { emailTokenRepositoryContract } from '../contracts/email-token-repository.contract.js';
import { describeWithDb, useTestDatabase } from './db.js';

describeWithDb('PostgreSQL', () => {
  const prisma = useTestDatabase(); // truncates tables before each test
  emailTokenRepositoryContract('PrismaEmailTokenRepository', async () => ({
    tokens: new PrismaEmailTokenRepository(prisma),
    createUser: async () =>
      (
        await prisma.user.create({
          data: { name: 'Test', email: `${randomUUID()}@example.com`, passwordHash: 'x' },
        })
      ).id,
  }));
});
