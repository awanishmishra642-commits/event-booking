import { createHash, randomBytes } from 'node:crypto';
import type { Clock } from '../../shared/clock.js';
import { AppError } from '../../shared/errors/app-error.js';
import type { SignOptions, TokenPayload, TokenService } from './auth.types.js';
import type { SessionRepository } from './session.repository.js';

const UNIT_MS = { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000 } as const;

/** "15m" / "12h" / "30d" (already validated by loadConfig) in milliseconds. */
export function durationMs(duration: string): number {
  const match = /^(\d+)([smhd])$/.exec(duration);
  if (!match) throw new Error(`Invalid duration: ${duration}`);
  return Number(match[1]) * UNIT_MS[match[2] as keyof typeof UNIT_MS];
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/**
 * Server-side sessions behind random opaque tokens (256 bits). Unlike a self-contained
 * JWT, a session can be ended at once (logout, password reset, staff removed), and the
 * role is read from the database on every request, so a role change applies immediately.
 */
export class SessionTokenService implements TokenService {
  private readonly ttlMs: number;
  private readonly rememberTtlMs: number;

  constructor(
    private readonly sessions: SessionRepository,
    private readonly clock: Clock,
    { ttl, rememberTtl }: { ttl: string; rememberTtl: string },
  ) {
    this.ttlMs = durationMs(ttl);
    this.rememberTtlMs = durationMs(rememberTtl);
  }

  async sign({ userId }: TokenPayload, { remember = false }: SignOptions = {}): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    const now = this.clock.now();
    await this.sessions.create({
      tokenHash: hashToken(token),
      userId,
      expiresAt: new Date(now.getTime() + (remember ? this.rememberTtlMs : this.ttlMs)),
      now,
    });
    return token;
  }

  async verify(token: string): Promise<TokenPayload> {
    const session = await this.sessions.findActive(hashToken(token), this.clock.now());
    // Never tell the client *why* (unknown, expired, revoked): it helps attackers.
    if (!session) throw new AppError('UNAUTHENTICATED', 'Invalid or expired session');
    return session;
  }

  revoke(token: string): Promise<void> {
    return this.sessions.revoke(hashToken(token), this.clock.now());
  }

  revokeAllForUser(userId: string): Promise<void> {
    return this.sessions.revokeAllForUser(userId, this.clock.now());
  }
}
