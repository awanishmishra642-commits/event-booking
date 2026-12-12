import { beforeEach, describe, expect, it } from 'vitest';
import type { EventRepository } from '../../src/modules/events/event.repository.js';
import type { SupportRequestRepository } from '../../src/modules/support/support.repository.js';
import { anEvent, NOW } from './event-repository.contract.js';

export interface SupportRepos {
  events: EventRepository;
  requests: SupportRequestRepository;
  /** Creates a user (real rows for foreign keys) and returns its id. */
  createUser: (name?: string) => Promise<string>;
}

const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

/** Behaviour every SupportRequestRepository must have (fake and PostgreSQL). */
export function supportRequestRepositoryContract(
  name: string,
  makeRepos: () => Promise<SupportRepos>,
) {
  describe(`${name} (SupportRequestRepository contract)`, () => {
    let events: EventRepository;
    let requests: SupportRequestRepository;
    let createUser: SupportRepos['createUser'];

    beforeEach(async () => {
      ({ events, requests, createUser } = await makeRepos());
    });

    it('stores a request and lists it for its author, newest first, with the event', async () => {
      const alice = await createUser('Alice');
      const event = await events.create(anEvent({ code: 'BIG-GIG', name: 'Big Gig' }));

      const first = await requests.create({
        userId: alice,
        kind: 'GENERAL',
        eventId: null,
        tickets: null,
        message: 'Is there parking?',
        now: NOW,
      });
      const second = await requests.create({
        userId: alice,
        kind: 'BULK_BOOKING',
        eventId: event.id,
        tickets: 40,
        message: 'Company outing',
        now: later(5),
      });

      expect(second).toEqual({
        id: expect.any(String),
        userId: alice,
        kind: 'BULK_BOOKING',
        eventId: event.id,
        tickets: 40,
        message: 'Company outing',
        status: 'OPEN',
        response: null,
        handledById: null,
        createdAt: later(5),
        updatedAt: later(5),
      });
      const mine = await requests.listForUser(alice);
      expect(mine.map((r) => r.id)).toEqual([second.id, first.id]);
      expect(mine[0]?.event).toEqual({ id: event.id, code: 'BIG-GIG', name: 'Big Gig' });
      expect(mine[1]?.event).toBeNull();
      await expect(requests.listForUser(await createUser())).resolves.toEqual([]);
    });

    it('lists by status for staff, oldest first, with who asked', async () => {
      const alice = await createUser('Alice');
      const bob = await createUser('Bob');
      const base = { kind: 'GENERAL' as const, eventId: null, tickets: null, message: 'Hi' };
      const old = await requests.create({ ...base, userId: bob, now: NOW });
      const recent = await requests.create({ ...base, userId: alice, now: later(10) });
      await requests.update(recent.id, {
        status: 'RESOLVED',
        response: 'Done',
        handledById: bob,
        now: later(20),
      });

      const open = await requests.list({ status: 'OPEN' });
      expect(open.map((r) => r.id)).toEqual([old.id]);
      expect(open[0]?.user).toEqual({ id: bob, name: 'Bob', email: expect.any(String) });
      expect((await requests.list({})).map((r) => r.id)).toEqual([old.id, recent.id]);
    });

    it('updates status and the staff reply, and reports unknown ids', async () => {
      const alice = await createUser('Alice');
      const agent = await createUser('Agent');
      const request = await requests.create({
        userId: alice,
        kind: 'GENERAL',
        eventId: null,
        tickets: null,
        message: 'Hi',
        now: NOW,
      });

      const updated = await requests.update(request.id, {
        status: 'RESOLVED',
        response: 'Booked 40 seats for you.',
        handledById: agent,
        now: later(30),
      });

      expect(updated).toMatchObject({
        status: 'RESOLVED',
        response: 'Booked 40 seats for you.',
        handledById: agent,
        updatedAt: later(30),
      });
      await expect(requests.findById(request.id)).resolves.toEqual(updated);
      await expect(
        requests.update('00000000-0000-0000-0000-000000000000', { handledById: agent, now: NOW }),
      ).resolves.toBeNull();
    });
  });
}
