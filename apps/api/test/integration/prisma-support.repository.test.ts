import { randomUUID } from 'node:crypto';
import { PrismaBookingRepository } from '../../src/modules/bookings/prisma-booking.repository.js';
import { PrismaEventRepository } from '../../src/modules/events/prisma-event.repository.js';
import { PrismaSupportRequestRepository } from '../../src/modules/support/prisma-support.repository.js';
import { NOW } from '../contracts/event-repository.contract.js';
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
    createBooking: async (userId, eventId) => {
      const outcome = await new PrismaBookingRepository(prisma).book({
        userId,
        eventId,
        tickets: 1,
        now: NOW,
      });
      if (!outcome.ok) throw new Error(outcome.reason);
      return outcome.booking.id;
    },
  }));
});
