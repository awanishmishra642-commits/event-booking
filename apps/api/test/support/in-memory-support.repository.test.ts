import { randomUUID } from 'node:crypto';
import { supportRequestRepositoryContract } from '../contracts/support-request-repository.contract.js';
import { InMemoryEventRepository } from '../fakes/event-fakes.js';
import { InMemoryStore } from '../fakes/in-memory-store.js';
import { InMemorySupportRequestRepository } from '../fakes/support-fakes.js';

supportRequestRepositoryContract('InMemorySupportRequestRepository', async () => {
  const store = new InMemoryStore();
  return {
    events: new InMemoryEventRepository(store),
    requests: new InMemorySupportRequestRepository(store),
    createUser: async (name = 'Test') => {
      const id = randomUUID();
      store.users.push({ id, name, email: `${id}@example.com` });
      return id;
    },
  };
});
