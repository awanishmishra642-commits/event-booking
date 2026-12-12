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
    const user: UserRecord = { id: randomUUID(), createdAt: new Date(), ...data };
    this.users.push(user);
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

export class FakeTokenService implements TokenService {
  /** `token:<userId>:<role>`, with `:remember` appended for long-lived tokens. */
  async sign({ userId, role }: TokenPayload, options?: SignOptions): Promise<string> {
    return `token:${userId}:${role}${options?.remember ? ':remember' : ''}`;
  }

  async verify(token: string): Promise<TokenPayload> {
    const [prefix, userId, role] = token.split(':');
    if (prefix !== 'token' || !userId || !ROLES.includes(role as Role)) {
      throw new AppError('UNAUTHENTICATED', 'Invalid or expired token');
    }
    return { userId, role: role as Role };
  }
}
