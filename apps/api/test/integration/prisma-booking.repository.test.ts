import { randomUUID } from 'node:crypto';
import { PrismaBookingRepository } from '../../src/modules/bookings/prisma-booking.repository.js';
import { PrismaEventRepository } from '../../src/modules/events/prisma-event.repository.js';
import { bookingRepositoryContract } from '../contracts/booking-repository.contract.js';
import { describeWithDb, useTestDatabase } from './db.js';

describeWithDb('PostgreSQL', () => {
  const prisma = useTestDatabase(); // truncates tables before each test
  bookingRepositoryContract('PrismaBookingRepository', async () => ({
    events: new PrismaEventRepository(prisma),
    bookings: new PrismaBookingRepository(prisma),
    createUser: async () =>
      (
        await prisma.user.create({
          data: { name: 'Test', email: `${randomUUID()}@example.com`, passwordHash: 'x' },
        })
      ).id,
    createSupportRequest: async (userId, eventId) =>
      (
        await prisma.supportRequest.create({
          data: {
            userId,
            eventId,
            kind: 'BULK_BOOKING',
            tickets: 30,
            message: 'Group',
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        })
      ).id,
    supportRequestBookingId: async (id) =>
      (await prisma.supportRequest.findUnique({ where: { id } }))?.bookingId ?? null,
  }));
});
