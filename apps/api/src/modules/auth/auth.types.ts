/**
 * Roles a user can have. Registration always creates USER; ADMIN only comes from seeding;
 * SUPPORT accounts are created by an admin.
 */
export const ROLES = ['USER', 'ADMIN', 'SUPPORT'] as const;
export type Role = (typeof ROLES)[number];

/** What we put in (and trust from) an access token. */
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
  verify(token: string): Promise<TokenPayload>;
}
