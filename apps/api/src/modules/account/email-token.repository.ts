export type EmailTokenPurpose = 'VERIFY_EMAIL' | 'RESET_PASSWORD';

export interface NewEmailToken {
  /** SHA-256 of the token, hex. The token itself only travels in the email. */
  tokenHash: string;
  userId: string;
  purpose: EmailTokenPurpose;
  expiresAt: Date;
  now: Date;
}

/** Persistence port for one-use email links. Pinned down by its contract tests. */
export interface EmailTokenRepository {
  create(token: NewEmailToken): Promise<void>;
  /**
   * Marks the token used and returns its user, if it exists, has this purpose, is unused
   * and unexpired. Atomic: of several racing requests, one gets the user.
   */
  consume(tokenHash: string, purpose: EmailTokenPurpose, now: Date): Promise<string | null>;
}
