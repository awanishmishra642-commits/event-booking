import { beforeEach, describe, expect, it } from 'vitest';
import type { EventRepository } from '../../src/modules/events/event.repository.js';
import type { SupportRequestRepository } from '../../src/modules/support/support.repository.js';
import { anEvent, NOW } from './event-repository.contract.js';

export interface SupportRepos {
  events: EventRepository;
  requests: SupportRequestRepository;
  /** Creates a user (real rows for foreign keys) and returns its id. */
  createUser: (name?: string) => Promise<string>;
  /** Creates a confirmed booking (real row for the foreign key) and returns its id. */
  createBooking: (userId: string, eventId: string) => Promise<string>;
}

const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

const general = { kind: 'GENERAL' as const, eventId: null, tickets: null, contactEmail: null };

/** Behaviour every SupportRequestRepository must have (fake and PostgreSQL). */
export function supportRequestRepositoryContract(
  name: string,
  makeRepos: () => Promise<SupportRepos>,
) {
  describe(`${name} (SupportRequestRepository contract)`, () => {
    let events: EventRepository;
    let requests: SupportRequestRepository;
    let createUser: SupportRepos['createUser'];
    let createBooking: SupportRepos['createBooking'];

    beforeEach(async () => {
      ({ events, requests, createUser, createBooking } = await makeRepos());
    });

    it('changes status only from the expected statuses, once, even when racing', async () => {
      const alice = await createUser('Alice');
      const { id } = await requests.create({
        ...general,
        userId: alice,
        message: 'Help',
        now: NOW,
      });

      const results = await Promise.all(
        Array.from({ length: 3 }, () =>
          requests.update(id, { status: 'RESOLVED', from: ['OPEN'], now: later(1) }),
        ),
      );

      expect(results.filter((r) => r !== null)).toHaveLength(1);
      expect(await requests.update(id, { status: 'CLOSED', from: ['OPEN'], now: later(2) })).toBe(
        null,
      );
      expect((await requests.findById(id))?.status).toBe('RESOLVED');
    });

    it('stores a request and lists it for its author, newest first, with the event', async () => {
      const alice = await createUser('Alice');
      const event = await events.create(anEvent({ code: 'BIG-GIG', name: 'Big Gig' }));

      const first = await requests.create({
        ...general,
        userId: alice,
        message: 'Is there parking?',
        now: NOW,
      });
      const second = await requests.create({
        userId: alice,
        kind: 'BULK_BOOKING',
        eventId: event.id,
        tickets: 40,
        contactEmail: 'team@example.com',
        message: 'Company outing',
        now: later(5),
      });

      expect(second).toEqual({
        id: expect.any(String),
        userId: alice,
        kind: 'BULK_BOOKING',
        eventId: event.id,
        tickets: 40,
        contactEmail: 'team@example.com',
        message: 'Company outing',
        status: 'OPEN',
        handledById: null,
        bookingId: null,
        createdAt: later(5),
        updatedAt: later(5),
      });
      const mine = await requests.listForUser(alice);
      expect(mine.map((r) => r.id)).toEqual([second.id, first.id]);
      expect(mine[0]?.event).toEqual({ id: event.id, code: 'BIG-GIG', name: 'Big Gig' });
      expect(mine[0]?.messages).toEqual([]);
      expect(mine[1]?.event).toBeNull();
      await expect(requests.listForUser(await createUser())).resolves.toEqual([]);
    });

    it('lists by status for staff, oldest first, with who asked', async () => {
      const alice = await createUser('Alice');
      const bob = await createUser('Bob');
      const old = await requests.create({ ...general, message: 'Hi', userId: bob, now: NOW });
      const recent = await requests.create({
        ...general,
        message: 'Hi',
        userId: alice,
        now: later(10),
      });
      await requests.update(recent.id, { status: 'RESOLVED', handledById: bob, now: later(20) });

      const open = await requests.list({ status: 'OPEN' });
      expect(open.map((r) => r.id)).toEqual([old.id]);
      expect(open[0]?.user).toEqual({ id: bob, name: 'Bob', email: expect.any(String) });
      expect((await requests.list({})).map((r) => r.id)).toEqual([old.id, recent.id]);
    });

    it("pages the inbox and a customer's requests, and counts them", async () => {
      const alice = await createUser('Alice');
      const ids: string[] = [];
      for (let i = 0; i < 5; i++) {
        ids.push(
          (await requests.create({ ...general, message: `#${i}`, userId: alice, now: later(i) }))
            .id,
        );
      }

      const inbox = await requests.list({ status: 'OPEN', skip: 2, take: 2 });
      expect(inbox.map((r) => r.id)).toEqual([ids[2], ids[3]]);
      expect(await requests.count({ status: 'OPEN' })).toBe(5);
      expect(await requests.count({ status: 'CLOSED' })).toBe(0);

      const mine = await requests.listForUser(alice, { skip: 4, take: 2 });
      expect(mine.map((r) => r.id)).toEqual([ids[0]]); // newest first
      expect(await requests.countForUser(alice)).toBe(5);
    });

    it('keeps the conversation in order, with who wrote each message', async () => {
      const alice = await createUser('Alice');
      const agent = await createUser('Agent');
      const request = await requests.create({
        ...general,
        userId: alice,
        message: 'Hi',
        now: NOW,
      });

      const reply = await requests.addMessage({
        requestId: request.id,
        authorId: agent,
        fromStaff: true,
        body: 'Which booking?',
        now: later(1),
      });
      await requests.addMessage({
        requestId: request.id,
        authorId: alice,
        fromStaff: false,
        body: 'The jazz one',
        now: later(2),
      });

      expect(reply).toEqual({
        id: expect.any(String),
        body: 'Which booking?',
        fromStaff: true,
        author: { id: agent, name: 'Agent' },
        createdAt: later(1),
      });
      const [thread] = await requests.listForUser(alice);
      expect(thread?.messages.map((m) => [m.author.name, m.body])).toEqual([
        ['Agent', 'Which booking?'],
        ['Alice', 'The jazz one'],
      ]);
      expect(thread?.updatedAt).toEqual(later(2));
      await expect(requests.findDetailById(request.id)).resolves.toEqual(thread);
      await expect(
        requests.findDetailById('00000000-0000-0000-0000-000000000000'),
      ).resolves.toBeNull();
      await expect(
        requests.addMessage({
          requestId: '00000000-0000-0000-0000-000000000000',
          authorId: alice,
          fromStaff: false,
          body: 'x',
          now: NOW,
        }),
      ).resolves.toBeNull();
    });

    it('updates status, handler and the booking made, and reports unknown ids', async () => {
      const alice = await createUser('Alice');
      const agent = await createUser('Agent');
      const event = await events.create(anEvent({ code: 'BIG-GIG' }));
      const bookingId = await createBooking(alice, event.id);
      const request = await requests.create({
        ...general,
        userId: alice,
        message: 'Hi',
        now: NOW,
      });

      const updated = await requests.update(request.id, {
        status: 'CLOSED',
        handledById: agent,
        bookingId,
        now: later(30),
      });

      expect(updated).toMatchObject({
        status: 'CLOSED',
        handledById: agent,
        bookingId,
        updatedAt: later(30),
      });
      await expect(requests.findById(request.id)).resolves.toEqual(updated);
      await expect(
        requests.update('00000000-0000-0000-0000-000000000000', { status: 'OPEN', now: NOW }),
      ).resolves.toBeNull();
    });
  });
}
