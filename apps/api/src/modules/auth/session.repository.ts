import type { Role } from './auth.types.js';

export interface NewSession {
  /** SHA-256 of the token, hex. The token itself is never stored. */
  tokenHash: string;
  userId: string;
  expiresAt: Date;
  now: Date;
}

/** Persistence port for login sessions. Pinned down by the session repository contract. */
export interface SessionRepository {
  create(session: NewSession): Promise<void>;
  /** The session's user and their current role, unless it is unknown, expired or revoked. */
  findActive(tokenHash: string, now: Date): Promise<{ userId: string; role: Role } | null>;
  revoke(tokenHash: string, now: Date): Promise<void>;
  revokeAllForUser(userId: string, now: Date): Promise<void>;
}
