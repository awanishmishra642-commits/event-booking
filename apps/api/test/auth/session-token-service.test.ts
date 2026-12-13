import { beforeEach, describe, expect, it } from 'vitest';
import type { Role } from '../../src/modules/auth/auth.types.js';
import { SessionTokenService } from '../../src/modules/auth/session-token-service.js';
import { InMemorySessionRepository } from '../fakes/auth-fakes.js';
import { FixedClock } from '../helpers/fixed-clock.js';

const NOW = new Date('2030-01-01T12:00:00Z');

describe('SessionTokenService (server-side sessions)', () => {
  let clock: FixedClock;
  let roles: Map<string, Role>;
  let sessions: InMemorySessionRepository;
  let tokens: SessionTokenService;

  beforeEach(() => {
    clock = new FixedClock(NOW);
    roles = new Map([
      ['alice', 'USER'],
      ['sam', 'SUPPORT'],
    ]);
    sessions = new InMemorySessionRepository((id) => roles.get(id));
    tokens = new SessionTokenService(sessions, clock, { ttl: '12h', rememberTtl: '30d' });
  });

  it('issues a random opaque token and stores only its hash', async () => {
    const one = await tokens.sign({ userId: 'alice', role: 'USER' });
    const two = await tokens.sign({ userId: 'alice', role: 'USER' });

    expect(one).not.toBe(two);
    expect(one).not.toContain('alice');
    expect(one.length).toBeGreaterThanOrEqual(40);
    expect(sessions.records.map((s) => s.tokenHash)).not.toContain(one);
    expect(sessions.records[0]!.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(await tokens.verify(one)).toEqual({ userId: 'alice', role: 'USER' });
  });

  it('lasts 12 hours, or 30 days with "remember me"', async () => {
    const short = await tokens.sign({ userId: 'alice', role: 'USER' });
    const long = await tokens.sign({ userId: 'alice', role: 'USER' }, { remember: true });

    clock.advanceBy({ hours: 12 });
    await expect(tokens.verify(short)).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    clock.advanceBy({ hours: 24 * 29 });
    expect(await tokens.verify(long)).toEqual({ userId: 'alice', role: 'USER' });
  });

  it('reads the role fresh, so a change takes effect at once', async () => {
    const token = await tokens.sign({ userId: 'sam', role: 'SUPPORT' });

    roles.set('sam', 'USER');

    expect(await tokens.verify(token)).toEqual({ userId: 'sam', role: 'USER' });
  });

  it('can end one session (logout) or every session of a user', async () => {
    const phone = await tokens.sign({ userId: 'alice', role: 'USER' });
    const laptop = await tokens.sign({ userId: 'alice', role: 'USER' });
    const sams = await tokens.sign({ userId: 'sam', role: 'SUPPORT' });

    await tokens.revoke(phone);
    await expect(tokens.verify(phone)).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(await tokens.verify(laptop)).toMatchObject({ userId: 'alice' });

    await tokens.revokeAllForUser('alice');
    await expect(tokens.verify(laptop)).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(await tokens.verify(sams)).toMatchObject({ userId: 'sam' });
  });

  it('rejects garbage without saying why', async () => {
    await expect(tokens.verify('not-a-session')).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
      message: 'Invalid or expired session',
    });
  });
});
