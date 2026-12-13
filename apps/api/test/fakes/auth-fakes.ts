import type { NewSession, SessionRepository } from '../../src/modules/auth/session.repository.js';
import { randomUUID } from 'node:crypto';
import {
  ROLES,
  type PasswordHasher,
  type Role,
  type SignOptions,
  type TokenPayload,
  type TokenService,
} from '../../src/modules/auth/auth.types.js';
import type {
  NewUser,
  UserRecord,
  UserRepository,
} from '../../src/modules/users/user.repository.js';
import { AppError } from '../../src/shared/errors/app-error.js';

/**
 * In-memory stand-ins for unit tests only. The running app always uses PostgreSQL.
 * They follow the same contracts as the real adapters (e.g. unique email).
 */
export class InMemoryUserRepository implements UserRepository {
  readonly users: UserRecord[] = [];

  async findByEmail(email: string): Promise<UserRecord | null> {
    return this.users.find((u) => u.email === email) ?? null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    return this.users.find((u) => u.id === id) ?? null;
  }

  async create(data: NewUser): Promise<UserRecord> {
    if (this.users.some((u) => u.email === data.email)) {
      throw new AppError('EMAIL_TAKEN', 'Email is already registered');
    }
    const user: UserRecord = {
      id: randomUUID(),
      createdAt: new Date(),
      emailVerifiedAt: null,
      ...data,
    };
    this.users.push(user);
    return user;
  }

  async markEmailVerified(id: string, at: Date): Promise<void> {
    const user = this.users.find((u) => u.id === id);
    if (user) user.emailVerifiedAt ??= at;
  }

  async setPasswordHash(id: string, passwordHash: string): Promise<void> {
    const user = this.users.find((u) => u.id === id);
    if (user) user.passwordHash = passwordHash;
  }

  async setRole(id: string, role: Role): Promise<UserRecord | null> {
    const user = this.users.find((u) => u.id === id);
    if (!user) return null;
    user.role = role;
    return user;
  }

  async listByRoles(roles: Role[]): Promise<UserRecord[]> {
    return this.users
      .filter((u) => roles.includes(u.role))
      .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  }
}

/** Cheap reversible "hash" so tests stay fast; counts verify calls for timing-safety checks. */
export class FakePasswordHasher implements PasswordHasher {
  verifyCalls = 0;

  async hash(plain: string): Promise<string> {
    return `hashed:${plain}`;
  }

  async verify(plain: string, hash: string): Promise<boolean> {
    this.verifyCalls += 1;
    return hash === `hashed:${plain}`;
  }
}

/** In-memory SessionRepository; `roleOf` plays the join on users. */
export class InMemorySessionRepository implements SessionRepository {
  readonly records: (NewSession & { revokedAt: Date | null })[] = [];

  constructor(private readonly roleOf: (userId: string) => Role | undefined) {}

  async create(session: NewSession): Promise<void> {
    this.records.push({ ...session, revokedAt: null });
  }

  async findActive(tokenHash: string, now: Date): Promise<{ userId: string; role: Role } | null> {
    const session = this.records.find((s) => s.tokenHash === tokenHash);
    const role = session && this.roleOf(session.userId);
    if (!session || !role || session.revokedAt || session.expiresAt <= now) return null;
    return { userId: session.userId, role };
  }

  async revoke(tokenHash: string, now: Date): Promise<void> {
    for (const s of this.records) if (s.tokenHash === tokenHash) s.revokedAt ??= now;
  }

  async revokeAllForUser(userId: string, now: Date): Promise<void> {
    for (const s of this.records) if (s.userId === userId) s.revokedAt ??= now;
  }
}

export class FakeTokenService implements TokenService {
  private readonly revoked = new Set<string>();
  private readonly issued = new Map<string, Set<string>>();

  /** `token:<userId>:<role>`, with `:remember` appended for long-lived tokens. */
  async sign({ userId, role }: TokenPayload, options?: SignOptions): Promise<string> {
    const token = `token:${userId}:${role}${options?.remember ? ':remember' : ''}`;
    // Fake tokens repeat; a new login makes a revoked one good again, like a new session.
    this.revoked.delete(token);
    this.issued.set(userId, (this.issued.get(userId) ?? new Set()).add(token));
    return token;
  }

  async verify(token: string): Promise<TokenPayload> {
    const [prefix, userId, role] = token.split(':');
    if (prefix !== 'token' || !userId || !ROLES.includes(role as Role)) {
      throw new AppError('UNAUTHENTICATED', 'Invalid or expired token');
    }
    if (this.revoked.has(token)) {
      throw new AppError('UNAUTHENTICATED', 'Invalid or expired token');
    }
    return { userId, role: role as Role };
  }

  async revoke(token: string): Promise<void> {
    this.revoked.add(token);
  }

  async revokeAllForUser(userId: string): Promise<void> {
    for (const token of this.issued.get(userId) ?? []) this.revoked.add(token);
  }
}
