import { randomUUID } from 'node:crypto';
import { PrismaSessionRepository } from '../../src/modules/auth/prisma-session.repository.js';
import { sessionRepositoryContract } from '../contracts/session-repository.contract.js';
import { describeWithDb, useTestDatabase } from './db.js';

describeWithDb('PostgreSQL', () => {
  const prisma = useTestDatabase(); // truncates tables before each test
  sessionRepositoryContract('PrismaSessionRepository', async () => ({
    sessions: new PrismaSessionRepository(prisma),
    createUser: async (role = 'USER') =>
      (
        await prisma.user.create({
          data: { name: 'Test', email: `${randomUUID()}@example.com`, passwordHash: 'x', role },
        })
      ).id,
    setRole: async (id, role) => void (await prisma.user.update({ where: { id }, data: { role } })),
  }));
});
