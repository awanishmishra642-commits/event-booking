import { randomUUID } from 'node:crypto';
import { emailTokenRepositoryContract } from '../contracts/email-token-repository.contract.js';
import { InMemoryEmailTokenRepository } from '../fakes/account-fakes.js';

emailTokenRepositoryContract('InMemoryEmailTokenRepository', async () => ({
  tokens: new InMemoryEmailTokenRepository(),
  createUser: async () => randomUUID(),
}));
