import { randomUUID } from 'node:crypto';
import { bookingRepositoryContract } from '../contracts/booking-repository.contract.js';
import { InMemoryBookingRepository } from '../fakes/booking-fakes.js';
import { InMemoryEventRepository } from '../fakes/event-fakes.js';
import { InMemoryStore } from '../fakes/in-memory-store.js';

bookingRepositoryContract('InMemoryBookingRepository', async () => {
  const store = new InMemoryStore();
  return {
    events: new InMemoryEventRepository(store),
    bookings: new InMemoryBookingRepository(store),
    createUser: async () => randomUUID(),
    createSupportRequest: async (userId, eventId) => {
      const id = randomUUID();
      store.supportRequests.push({
        id,
        userId,
        kind: 'BULK_BOOKING',
        eventId,
        tickets: 30,
        contactEmail: null,
        message: 'Group',
        status: 'OPEN',
        handledById: null,
        bookingId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      return id;
    },
    supportRequestBookingId: async (id) =>
      store.supportRequests.find((r) => r.id === id)?.bookingId ?? null,
  };
});
