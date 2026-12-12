import { jwtVerify, SignJWT } from 'jose';
import type { Clock } from '../../shared/clock.js';
import { AppError } from '../../shared/errors/app-error.js';
import {
  ROLES,
  type Role,
  type SignOptions,
  type TokenPayload,
  type TokenService,
} from './auth.types.js';

const ALGORITHM = 'HS256';
const UNIT_SECONDS = { s: 1, m: 60, h: 3600, d: 86400 } as const;

/** Converts "15m" / "1h" / "7d" (already validated by loadConfig) to seconds. */
function toSeconds(duration: string): number {
  const match = /^(\d+)([smhd])$/.exec(duration);
  if (!match) throw new Error(`Invalid duration: ${duration}`);
  return Number(match[1]) * UNIT_SECONDS[match[2] as keyof typeof UNIT_SECONDS];
}

function isRole(value: unknown): value is Role {
  return ROLES.includes(value as Role);
}

interface JwtTokenServiceOptions {
  secret: string;
  expiresIn: string;
  /** Lifetime of "remember me" tokens. */
  rememberExpiresIn?: string;
  clock: Clock;
}

/**
 * HS256 access tokens carrying `sub` (user id) and `role`.
 * Both signing and verification read time from the injected clock, so expiry is testable.
 */
export class JwtTokenService implements TokenService {
  private readonly key: Uint8Array;
  private readonly ttlSeconds: number;
  private readonly rememberTtlSeconds: number;
  private readonly clock: Clock;

  constructor({ secret, expiresIn, rememberExpiresIn = '30d', clock }: JwtTokenServiceOptions) {
    this.key = new TextEncoder().encode(secret);
    this.ttlSeconds = toSeconds(expiresIn);
    this.rememberTtlSeconds = toSeconds(rememberExpiresIn);
    this.clock = clock;
  }

  async sign(
    { userId, role }: TokenPayload,
    { remember = false }: SignOptions = {},
  ): Promise<string> {
    const issuedAt = Math.floor(this.clock.now().getTime() / 1000);
    const ttl = remember ? this.rememberTtlSeconds : this.ttlSeconds;
    return new SignJWT({ role })
      .setProtectedHeader({ alg: ALGORITHM })
      .setSubject(userId)
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + ttl)
      .sign(this.key);
  }

  async verify(token: string): Promise<TokenPayload> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        algorithms: [ALGORITHM],
        currentDate: this.clock.now(),
        requiredClaims: ['sub', 'exp'],
      });
      if (!payload.sub || !isRole(payload.role)) throw new Error('Unexpected token claims');
      return { userId: payload.sub, role: payload.role };
    } catch {
      // Never tell the client *why* a token failed (expired vs forged): it helps attackers.
      throw new AppError('UNAUTHENTICATED', 'Invalid or expired token');
    }
  }
}
