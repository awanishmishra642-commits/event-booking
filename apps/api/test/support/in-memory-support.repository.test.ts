import { randomUUID } from 'node:crypto';
import { supportRequestRepositoryContract } from '../contracts/support-request-repository.contract.js';
import { InMemoryBookingRepository } from '../fakes/booking-fakes.js';
import { InMemoryEventRepository } from '../fakes/event-fakes.js';
import { InMemoryStore } from '../fakes/in-memory-store.js';
import { InMemorySupportRequestRepository } from '../fakes/support-fakes.js';
import { NOW } from '../contracts/event-repository.contract.js';

supportRequestRepositoryContract('InMemorySupportRequestRepository', async () => {
  const store = new InMemoryStore();
  const bookings = new InMemoryBookingRepository(store);
  return {
    events: new InMemoryEventRepository(store),
    requests: new InMemorySupportRequestRepository(store),
    createUser: async (name = 'Test') => {
      const id = randomUUID();
      store.users.push({ id, name, email: `${id}@example.com` });
      return id;
    },
    createBooking: async (userId, eventId) => {
      const outcome = await bookings.book({ userId, eventId, tickets: 1, now: NOW });
      if (!outcome.ok) throw new Error(outcome.reason);
      return outcome.booking.id;
    },
  };
});
