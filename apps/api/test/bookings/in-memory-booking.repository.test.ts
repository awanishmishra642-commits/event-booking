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
  };
});
