import { randomUUID } from 'node:crypto';
import type { Role } from '../../src/modules/auth/auth.types.js';
import { sessionRepositoryContract } from '../contracts/session-repository.contract.js';
import { InMemorySessionRepository } from '../fakes/auth-fakes.js';

sessionRepositoryContract('InMemorySessionRepository', async () => {
  const roles = new Map<string, Role>();
  return {
    sessions: new InMemorySessionRepository((id) => roles.get(id)),
    createUser: async (role = 'USER') => {
      const id = randomUUID();
      roles.set(id, role);
      return id;
    },
    setRole: async (id, role) => void roles.set(id, role),
  };
});
