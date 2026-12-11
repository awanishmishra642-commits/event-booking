import { eventRepositoryContract } from '../contracts/event-repository.contract.js';
import { InMemoryEventRepository } from '../fakes/event-fakes.js';

eventRepositoryContract('InMemoryEventRepository', () => new InMemoryEventRepository());
