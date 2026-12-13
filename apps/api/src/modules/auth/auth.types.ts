/**
 * Roles a user can have. Registration always creates USER; ADMIN only comes from seeding;
 * SUPPORT accounts are created by an admin.
 */
export const ROLES = ['USER', 'ADMIN', 'SUPPORT'] as const;
export type Role = (typeof ROLES)[number];

/** Who a session belongs to, and their role right now. */
export interface TokenPayload {
  userId: string;
  role: Role;
}

/** Hashes and checks passwords. Lets the auth service stay free of crypto details. */
export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  verify(plain: string, hash: string): Promise<boolean>;
}

/** Issues and validates access tokens. `verify` throws AppError('UNAUTHENTICATED') on any problem. */
export interface SignOptions {
  /** "Remember me": issue a long-lived token instead of a short session. */
  remember?: boolean;
}

export interface TokenService {
  sign(payload: TokenPayload, options?: SignOptions): Promise<string>;
  /** The session's user and their current role. */
  verify(token: string): Promise<TokenPayload>;
  /** Ends one session (logout). Unknown tokens are ignored. */
  revoke(token: string): Promise<void>;
  /** Ends every session of a user (password reset, staff removed). */
  revokeAllForUser(userId: string): Promise<void>;
}
