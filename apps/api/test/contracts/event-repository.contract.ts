import { beforeEach, describe, expect, it } from 'vitest';
import type { EventRepository, NewEvent } from '../../src/modules/events/event.repository.js';

/** "Now" for every contract test: events before this are in the past. */
export const NOW = new Date('2030-01-01T12:00:00Z');

const at = (iso: string) => new Date(iso);

export function anEvent(overrides: Partial<NewEvent> = {}): NewEvent {
  return {
    code: 'ROCK-24',
    name: 'Rock Night',
    venue: 'Arena One',
    category: 'CONCERT',
    startsAt: at('2030-06-01T19:30:00Z'),
    priceMinor: 49950,
    seatsAvailable: 200,
    // Not the default, so the contract proves the time zone is really stored.
    timezone: 'Europe/London',
    ...overrides,
  };
}

/**
 * Behaviour every EventRepository must have. Runs against the in-memory fake (unit tests)
 * and against PostgreSQL (integration tests), so the fake can be trusted in route tests.
 * `makeRepo` is called before each test and must return an empty repository.
 */
export function eventRepositoryContract(
  name: string,
  makeRepo: () => EventRepository | Promise<EventRepository>,
  describeFn: typeof describe = describe,
) {
  describeFn(`${name} (EventRepository contract)`, () => {
    let repo: EventRepository;

    beforeEach(async () => {
      repo = await makeRepo();
    });

    describe('create / findById / findByCode', () => {
      it('stores an event and returns it with id and timestamps', async () => {
        const created = await repo.create(anEvent());

        expect(created).toEqual({
          ...anEvent(),
          id: expect.any(String),
          createdAt: expect.any(Date),
          updatedAt: expect.any(Date),
        });
        await expect(repo.findById(created.id)).resolves.toEqual(created);
        await expect(repo.findByCode('ROCK-24')).resolves.toEqual(created);
      });

      it('returns null for unknown ids and codes', async () => {
        await expect(repo.findById('00000000-0000-0000-0000-000000000000')).resolves.toBeNull();
        await expect(repo.findByCode('NOPE')).resolves.toBeNull();
      });

      it('rejects a duplicate code with EVENT_CODE_TAKEN', async () => {
        await repo.create(anEvent());

        await expect(repo.create(anEvent({ name: 'Other' }))).rejects.toMatchObject({
          code: 'EVENT_CODE_TAKEN',
          status: 409,
        });
      });
    });

    describe('update', () => {
      it('applies a partial patch and returns the updated event', async () => {
        const created = await repo.create(anEvent());

        const updated = await repo.update(created.id, { name: 'Rock Night II', seatsAvailable: 5 });

        expect(updated).toMatchObject({ ...anEvent(), name: 'Rock Night II', seatsAvailable: 5 });
        await expect(repo.findById(created.id)).resolves.toEqual(updated);
      });

      it("rejects taking another event's code with EVENT_CODE_TAKEN", async () => {
        await repo.create(anEvent({ code: 'TAKEN-1' }));
        const other = await repo.create(anEvent({ code: 'OTHER-1' }));

        await expect(repo.update(other.id, { code: 'TAKEN-1' })).rejects.toMatchObject({
          code: 'EVENT_CODE_TAKEN',
        });
      });

      it('returns null for an unknown id', async () => {
        await expect(
          repo.update('00000000-0000-0000-0000-000000000000', { name: 'x' }),
        ).resolves.toBeNull();
      });
    });

    describe('softDelete', () => {
      it('hides the event from findById and search but keeps its code reserved', async () => {
        const created = await repo.create(anEvent());

        await expect(repo.softDelete(created.id, NOW)).resolves.toBe(true);

        await expect(repo.findById(created.id)).resolves.toBeNull();
        await expect(repo.search({ startsAfter: NOW, skip: 0, take: 10 })).resolves.toEqual({
          items: [],
          total: 0,
        });
        await expect(repo.create(anEvent())).rejects.toMatchObject({ code: 'EVENT_CODE_TAKEN' });
      });

      it('returns false for an unknown or already deleted event, and update ignores it', async () => {
        const created = await repo.create(anEvent());
        await repo.softDelete(created.id, NOW);

        await expect(repo.softDelete(created.id, NOW)).resolves.toBe(false);
        await expect(repo.update(created.id, { name: 'ghost' })).resolves.toBeNull();
      });
    });

    describe('search', () => {
      const all = { startsAfter: NOW, skip: 0, take: 50 };

      beforeEach(async () => {
        await repo.create(anEvent({ code: 'PAST', startsAt: at('2029-12-31T10:00:00Z') }));
        await repo.create(
          anEvent({
            code: 'JAZZ',
            name: 'Smooth Jazz Evening',
            venue: 'Blue Hall',
            startsAt: at('2030-03-01T20:00:00Z'),
            priceMinor: 1500,
          }),
        );
        await repo.create(
          anEvent({
            code: 'ROCK',
            name: 'Rock Night',
            venue: 'Arena One',
            startsAt: at('2030-02-01T20:00:00Z'),
            priceMinor: 49950,
          }),
        );
        await repo.create(
          anEvent({
            code: 'DEVCONF',
            name: 'Dev Conference',
            venue: 'Blue Hall Annex',
            category: 'CONFERENCE',
            startsAt: at('2030-04-01T09:00:00Z'),
            priceMinor: 99900,
          }),
        );
      });

      const codes = (result: { items: { code: string }[] }) => result.items.map((e) => e.code);

      it('returns only upcoming events, soonest first, with the total', async () => {
        const result = await repo.search(all);

        expect(codes(result)).toEqual(['ROCK', 'JAZZ', 'DEVCONF']);
        expect(result.total).toBe(3);
      });

      it('matches q against the name, case-insensitively', async () => {
        expect(codes(await repo.search({ ...all, q: 'JAZZ' }))).toEqual(['JAZZ']);
      });

      it('matches venue as a case-insensitive substring', async () => {
        expect(codes(await repo.search({ ...all, venue: 'blue hall' }))).toEqual([
          'JAZZ',
          'DEVCONF',
        ]);
      });

      it('filters by exact category', async () => {
        expect(codes(await repo.search({ ...all, category: 'CONFERENCE' }))).toEqual(['DEVCONF']);
      });

      it('filters by an inclusive date range', async () => {
        const result = await repo.search({
          ...all,
          from: at('2030-02-01T20:00:00Z'),
          to: at('2030-03-01T20:00:00Z'),
        });

        expect(codes(result)).toEqual(['ROCK', 'JAZZ']);
      });

      it('never returns past events, even when "from" is in the past', async () => {
        const result = await repo.search({ ...all, from: at('2029-01-01T00:00:00Z') });

        expect(codes(result)).not.toContain('PAST');
      });

      it('filters by an inclusive price range in minor units', async () => {
        const result = await repo.search({ ...all, minPriceMinor: 1500, maxPriceMinor: 49950 });

        expect(codes(result)).toEqual(['ROCK', 'JAZZ']);
      });

      it('combines filters with AND', async () => {
        const result = await repo.search({ ...all, venue: 'blue', maxPriceMinor: 2000 });

        expect(codes(result)).toEqual(['JAZZ']);
      });

      it('pages with skip/take while total counts every match', async () => {
        const page2 = await repo.search({ ...all, skip: 1, take: 1 });

        expect(codes(page2)).toEqual(['JAZZ']);
        expect(page2.total).toBe(3);
      });

      it('treats q as plain text, not a pattern', async () => {
        expect((await repo.search({ ...all, q: '%' })).total).toBe(0);
        expect((await repo.search({ ...all, q: '_' })).total).toBe(0);
      });
    });
  });
}
