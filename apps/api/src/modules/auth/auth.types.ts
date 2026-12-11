/** Roles a user can have. Registration always creates USER; ADMIN only comes from seeding. */
export const ROLES = ['USER', 'ADMIN'] as const;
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
export interface TokenService {
  sign(payload: TokenPayload): Promise<string>;
  verify(token: string): Promise<TokenPayload>;
}
