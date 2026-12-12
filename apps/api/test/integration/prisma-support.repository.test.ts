import { randomUUID } from 'node:crypto';
import { PrismaEventRepository } from '../../src/modules/events/prisma-event.repository.js';
import { PrismaSupportRequestRepository } from '../../src/modules/support/prisma-support.repository.js';
import { supportRequestRepositoryContract } from '../contracts/support-request-repository.contract.js';
import { describeWithDb, useTestDatabase } from './db.js';

describeWithDb('PostgreSQL', () => {
  const prisma = useTestDatabase(); // truncates tables before each test
  supportRequestRepositoryContract('PrismaSupportRequestRepository', async () => ({
    events: new PrismaEventRepository(prisma),
    requests: new PrismaSupportRequestRepository(prisma),
    createUser: async (name = 'Test') =>
      (
        await prisma.user.create({
          data: { name, email: `${randomUUID()}@example.com`, passwordHash: 'x' },
        })
      ).id,
  }));
});
