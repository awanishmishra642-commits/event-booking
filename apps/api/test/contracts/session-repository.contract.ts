import { beforeEach, describe, expect, it } from 'vitest';
import type { Role } from '../../src/modules/auth/auth.types.js';
import type { SessionRepository } from '../../src/modules/auth/session.repository.js';
import { NOW } from './event-repository.contract.js';

export interface SessionRepos {
  sessions: SessionRepository;
  /** Creates a user with the role (real rows for foreign keys); returns its id. */
  createUser: (role?: Role) => Promise<string>;
  setRole: (userId: string, role: Role) => Promise<void>;
}

const later = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000);
const hash = (n: number) => n.toString(16).padStart(64, '0');

/** Behaviour every SessionRepository must have (fake and PostgreSQL). */
export function sessionRepositoryContract(name: string, makeRepos: () => Promise<SessionRepos>) {
  describe(`${name} (SessionRepository contract)`, () => {
    let sessions: SessionRepository;
    let createUser: SessionRepos['createUser'];
    let setRole: SessionRepos['setRole'];

    beforeEach(async () => {
      ({ sessions, createUser, setRole } = await makeRepos());
    });

    it("finds an active session with its user's current role", async () => {
      const sam = await createUser('SUPPORT');
      await sessions.create({ tokenHash: hash(1), userId: sam, expiresAt: later(12), now: NOW });

      expect(await sessions.findActive(hash(1), NOW)).toEqual({ userId: sam, role: 'SUPPORT' });
      await setRole(sam, 'USER');
      expect(await sessions.findActive(hash(1), later(1))).toEqual({ userId: sam, role: 'USER' });
    });

    it('does not find unknown or expired sessions', async () => {
      const alice = await createUser();
      await sessions.create({ tokenHash: hash(2), userId: alice, expiresAt: later(1), now: NOW });

      expect(await sessions.findActive(hash(3), NOW)).toBeNull();
      expect(await sessions.findActive(hash(2), later(1))).toBeNull();
    });

    it("revokes one session, or all of a user's sessions, leaving others alone", async () => {
      const alice = await createUser();
      const bob = await createUser();
      for (const [n, userId] of [
        [1, alice],
        [2, alice],
        [3, alice],
        [4, bob],
      ] as const) {
        await sessions.create({ tokenHash: hash(n), userId, expiresAt: later(12), now: NOW });
      }

      await sessions.revoke(hash(1), NOW);
      expect(await sessions.findActive(hash(1), NOW)).toBeNull();
      expect(await sessions.findActive(hash(2), NOW)).not.toBeNull();

      await sessions.revokeAllForUser(alice, NOW);
      expect(await sessions.findActive(hash(2), NOW)).toBeNull();
      expect(await sessions.findActive(hash(3), NOW)).toBeNull();
      expect(await sessions.findActive(hash(4), NOW)).toEqual({ userId: bob, role: 'USER' });
    });
  });
}
