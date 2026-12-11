import { PrismaEventRepository } from '../../src/modules/events/prisma-event.repository.js';
import { eventRepositoryContract } from '../contracts/event-repository.contract.js';
import { describeWithDb, useTestDatabase } from './db.js';

describeWithDb('PostgreSQL', () => {
  const prisma = useTestDatabase(); // truncates tables before each test
  eventRepositoryContract('PrismaEventRepository', () => new PrismaEventRepository(prisma));
});
