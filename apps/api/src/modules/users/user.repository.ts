import type { Role } from '../auth/auth.types.js';

/** A user as stored, including the password hash. Never send this to a client. */
export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: Date;
}

export type NewUser = Pick<UserRecord, 'name' | 'email' | 'passwordHash' | 'role'>;

/** The safe, client-facing view of a user. */
export type PublicUser = Omit<UserRecord, 'passwordHash'>;

/**
 * Persistence port for users. `create` must reject a duplicate email with
 * AppError('EMAIL_TAKEN'), even under a race (the database unique index enforces it).
 */
export interface UserRepository {
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  create(data: NewUser): Promise<UserRecord>;
  /** Users with any of these roles, ordered by name. */
  listByRoles(roles: Role[]): Promise<UserRecord[]>;
  /** Null when no such user. */
  setRole(id: string, role: Role): Promise<UserRecord | null>;
}

export function toPublicUser({ passwordHash: _hidden, ...user }: UserRecord): PublicUser {
  return user;
}
