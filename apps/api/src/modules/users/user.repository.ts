import type { Role } from '../auth/auth.types.js';

/** A user as stored, including the password hash. Never send this to a client. */
export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  /** When the user proved they own the address; null until then. */
  emailVerifiedAt: Date | null;
  createdAt: Date;
}

export type NewUser = Pick<UserRecord, 'name' | 'email' | 'passwordHash' | 'role'> &
  Partial<Pick<UserRecord, 'emailVerifiedAt'>>;

/** The safe, client-facing view of a user. */
export type PublicUser = Omit<UserRecord, 'passwordHash' | 'emailVerifiedAt'> & {
  emailVerified: boolean;
};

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
  markEmailVerified(id: string, at: Date): Promise<void>;
  setPasswordHash(id: string, passwordHash: string): Promise<void>;
}

export function toPublicUser({
  passwordHash: _hidden,
  emailVerifiedAt,
  ...user
}: UserRecord): PublicUser {
  return { ...user, emailVerified: emailVerifiedAt !== null };
}
