import { beforeEach, describe, expect, it } from 'vitest';
import type { EmailTokenRepository } from '../../src/modules/account/email-token.repository.js';
import { NOW } from './event-repository.contract.js';

export interface EmailTokenRepos {
  tokens: EmailTokenRepository;
  createUser: () => Promise<string>;
}

const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const hash = (n: number) => n.toString(16).padStart(64, '0');

/** Behaviour every EmailTokenRepository must have (fake and PostgreSQL). */
export function emailTokenRepositoryContract(
  name: string,
  makeRepos: () => Promise<EmailTokenRepos>,
) {
  describe(`${name} (EmailTokenRepository contract)`, () => {
    let tokens: EmailTokenRepository;
    let alice: string;

    beforeEach(async () => {
      const repos = await makeRepos();
      tokens = repos.tokens;
      alice = await repos.createUser();
    });

    const create = (n: number, purpose: 'VERIFY_EMAIL' | 'RESET_PASSWORD', minutes = 60) =>
      tokens.create({
        tokenHash: hash(n),
        userId: alice,
        purpose,
        expiresAt: later(minutes),
        now: NOW,
      });

    it('consumes a token once, for its purpose only, returning its user', async () => {
      await create(1, 'RESET_PASSWORD');

      expect(await tokens.consume(hash(1), 'VERIFY_EMAIL', NOW)).toBeNull();
      expect(await tokens.consume(hash(1), 'RESET_PASSWORD', NOW)).toBe(alice);
      expect(await tokens.consume(hash(1), 'RESET_PASSWORD', NOW)).toBeNull();
    });

    it('does not consume unknown or expired tokens', async () => {
      await create(2, 'VERIFY_EMAIL', 30);

      expect(await tokens.consume(hash(3), 'VERIFY_EMAIL', NOW)).toBeNull();
      expect(await tokens.consume(hash(2), 'VERIFY_EMAIL', later(30))).toBeNull();
    });

    it('hands a token to exactly one of several racing requests', async () => {
      await create(4, 'RESET_PASSWORD');

      const results = await Promise.all(
        Array.from({ length: 5 }, () => tokens.consume(hash(4), 'RESET_PASSWORD', NOW)),
      );

      expect(results.filter(Boolean)).toEqual([alice]);
    });
  });
}
