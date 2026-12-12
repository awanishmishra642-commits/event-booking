import { beforeEach, describe, expect, it } from 'vitest';
import { EventService } from '../../src/modules/events/event.service.js';
import type { CreateEventInput } from '../../src/modules/events/event.schemas.js';
import { InMemoryEventRepository } from '../fakes/event-fakes.js';
import { FixedClock } from '../helpers/fixed-clock.js';

const NOW = new Date('2030-01-01T12:00:00Z');
const MISSING_ID = '00000000-0000-0000-0000-000000000000';

function input(overrides: Partial<CreateEventInput> = {}): CreateEventInput {
  return {
    code: 'ROCK-24',
    name: 'Rock Night',
    venue: 'Arena One',
    category: 'CONCERT',
    startsAt: new Date('2030-06-01T19:30:00Z'),
    price: 499.5,
    seatsAvailable: 200,
    ...overrides,
  };
}

describe('EventService', () => {
  let repo: InMemoryEventRepository;
  let clock: FixedClock;
  let events: EventService;

  beforeEach(() => {
    repo = new InMemoryEventRepository();
    clock = new FixedClock(NOW);
    events = new EventService(repo, clock);
  });

  describe('create', () => {
    it('returns the event with the price in major units', async () => {
      const event = await events.create(input());

      expect(event).toEqual({
        id: expect.any(String),
        code: 'ROCK-24',
        name: 'Rock Night',
        venue: 'Arena One',
        category: 'CONCERT',
        startsAt: new Date('2030-06-01T19:30:00Z'),
        price: 499.5,
        seatsAvailable: 200,
        timezone: 'Asia/Kolkata', // the default when none is given
        createdAt: expect.any(Date),
        updatedAt: expect.any(Date),
      });
    });

    it('stores the price in minor units', async () => {
      const event = await events.create(input({ price: 19.99 }));

      expect((await repo.findById(event.id))?.priceMinor).toBe(1999);
    });

    it.each([
      ['in the past', new Date('2029-12-31T12:00:00Z')],
      ['exactly now', NOW],
    ])('rejects a start time %s with VALIDATION_ERROR on startsAt', async (_case, startsAt) => {
      await expect(events.create(input({ startsAt }))).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        details: { fields: [{ field: 'startsAt', message: 'Event must start in the future' }] },
      });
    });

    it('rejects a duplicate code with EVENT_CODE_TAKEN naming the code (BR-1)', async () => {
      await events.create(input());

      await expect(events.create(input({ name: 'Copy' }))).rejects.toMatchObject({
        code: 'EVENT_CODE_TAKEN',
        message: 'Event code ROCK-24 is already in use',
      });
    });
  });

  describe('getById', () => {
    it('returns an existing event', async () => {
      const created = await events.create(input());

      await expect(events.getById(created.id)).resolves.toEqual(created);
    });

    it('throws NOT_FOUND for an unknown event', async () => {
      await expect(events.getById(MISSING_ID)).rejects.toMatchObject({
        code: 'NOT_FOUND',
        message: 'Event not found',
      });
    });
  });

  describe('update', () => {
    it('applies a partial update, converting the price', async () => {
      const created = await events.create(input());

      const updated = await events.update(created.id, { name: 'Rock Night II', price: 10.5 });

      expect(updated).toMatchObject({ name: 'Rock Night II', price: 10.5, venue: 'Arena One' });
      expect((await repo.findById(created.id))?.priceMinor).toBe(1050);
    });

    it('allows re-sending the event its own code', async () => {
      const created = await events.create(input());

      await expect(
        events.update(created.id, { code: 'ROCK-24', name: 'x' }),
      ).resolves.toMatchObject({ code: 'ROCK-24', name: 'x' });
    });

    it("rejects another event's code with EVENT_CODE_TAKEN (BR-1)", async () => {
      await events.create(input({ code: 'TAKEN-1' }));
      const other = await events.create(input({ code: 'OTHER-1' }));

      await expect(events.update(other.id, { code: 'TAKEN-1' })).rejects.toMatchObject({
        code: 'EVENT_CODE_TAKEN',
      });
    });

    it('rejects moving the event into the past', async () => {
      const created = await events.create(input());

      await expect(
        events.update(created.id, { startsAt: new Date('2029-01-01T00:00:00Z') }),
      ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    });

    it('throws NOT_FOUND for an unknown event', async () => {
      await expect(events.update(MISSING_ID, { name: 'x' })).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
    });
  });

  describe('delete', () => {
    it('removes the event from view', async () => {
      const created = await events.create(input());

      await events.delete(created.id);

      await expect(events.getById(created.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });

    it('throws NOT_FOUND for an unknown or already deleted event', async () => {
      const created = await events.create(input());
      await events.delete(created.id);

      await expect(events.delete(created.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
      await expect(events.delete(MISSING_ID)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });
  });

  describe('search', () => {
    beforeEach(async () => {
      await events.create(
        input({ code: 'FEB', startsAt: new Date('2030-02-01T10:00:00Z'), price: 15 }),
      );
      await events.create(
        input({ code: 'MAR', startsAt: new Date('2030-03-01T10:00:00Z'), price: 25 }),
      );
      await events.create(
        input({ code: 'APR', startsAt: new Date('2030-04-01T10:00:00Z'), price: 35 }),
      );
    });

    it('returns a page of upcoming events with paging metadata', async () => {
      const result = await events.search({ page: 1, pageSize: 2 });

      expect(result.data.map((e) => e.code)).toEqual(['FEB', 'MAR']);
      expect(result.data[0]?.price).toBe(15);
      expect(result.meta).toEqual({ page: 1, pageSize: 2, total: 3, totalPages: 2 });
    });

    it('returns later pages', async () => {
      const result = await events.search({ page: 2, pageSize: 2 });

      expect(result.data.map((e) => e.code)).toEqual(['APR']);
    });

    it('filters prices given in major units', async () => {
      const result = await events.search({ page: 1, pageSize: 20, minPrice: 20, maxPrice: 30 });

      expect(result.data.map((e) => e.code)).toEqual(['MAR']);
    });

    it('drops events once their start time has passed', async () => {
      clock.advanceBy({ hours: 24 * 45 }); // now mid-February 2030

      const result = await events.search({ page: 1, pageSize: 20 });

      expect(result.data.map((e) => e.code)).toEqual(['MAR', 'APR']);
    });

    it('reports zero pages when nothing matches', async () => {
      const result = await events.search({ page: 1, pageSize: 20, q: 'nothing like this' });

      expect(result).toEqual({
        data: [],
        meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
      });
    });
  });
});

describe('EventService.addSeats', () => {
  it('adds seats and returns the updated event', async () => {
    const service = new EventService(new InMemoryEventRepository(), new FixedClock(NOW));
    const event = await service.create(input({ seatsAvailable: 0 }));

    await expect(service.addSeats(event.id, { seats: 50 })).resolves.toMatchObject({
      seatsAvailable: 50,
    });
  });

  it('responds NOT_FOUND for an unknown event', async () => {
    const service = new EventService(new InMemoryEventRepository(), new FixedClock(NOW));

    await expect(service.addSeats(MISSING_ID, { seats: 5 })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });
});
