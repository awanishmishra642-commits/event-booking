import { createHash, randomBytes } from 'node:crypto';
import type { Logger } from 'pino';
import type { Clock } from '../../shared/clock.js';
import { AppError } from '../../shared/errors/app-error.js';
import type { PasswordHasher, TokenService } from '../auth/auth.types.js';
import { toPublicUser, type PublicUser, type UserRepository } from '../users/user.repository.js';
import type { EmailTokenPurpose, EmailTokenRepository } from './email-token.repository.js';
import type { Mailer } from './mailer.js';

const VERIFY_TTL_MS = 24 * 3_600_000;
const RESET_TTL_MS = 3_600_000;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const invalid = () =>
  new AppError('INVALID_TOKEN', 'This link is invalid or has expired. Ask for a new one.');

/** Email-based account flows: confirming the address, and resetting a forgotten password. */
export class AccountService {
  constructor(
    private readonly users: UserRepository,
    private readonly emailTokens: EmailTokenRepository,
    private readonly sessions: TokenService,
    private readonly hasher: PasswordHasher,
    private readonly mailer: Mailer,
    private readonly clock: Clock,
    private readonly appUrl: string,
    private readonly log?: Logger,
  ) {}

  /** Emails a link to confirm the address. Never throws: a sign-up must not fail on email. */
  async sendVerification(userId: string): Promise<void> {
    try {
      const user = await this.users.findById(userId);
      if (!user || user.emailVerifiedAt) return;
      const link = await this.link(user.id, 'VERIFY_EMAIL', VERIFY_TTL_MS, '/verify-email');
      await this.mailer.send({
        to: user.email,
        subject: 'Confirm your email for Stubly',
        text: `Hi ${user.name},\n\nConfirm your email address to book tickets and contact support:\n${link}\n\nThe link works for 24 hours. If you didn't sign up for Stubly, ignore this email.`,
      });
    } catch (err) {
      this.log?.error({ err }, 'Could not send the verification email');
    }
  }

  async verifyEmail(token: string): Promise<PublicUser> {
    const userId = await this.emailTokens.consume(
      hashToken(token),
      'VERIFY_EMAIL',
      this.clock.now(),
    );
    if (!userId) throw invalid();
    await this.users.markEmailVerified(userId, this.clock.now());
    const user = await this.users.findById(userId);
    if (!user) throw invalid();
    return toPublicUser(user);
  }

  /**
   * Emails a reset link if the address has an account. The caller always answers the same
   * way, so nobody can use this to find out who has an account.
   */
  async requestPasswordReset(email: string): Promise<void> {
    try {
      const user = await this.users.findByEmail(email.trim().toLowerCase());
      if (!user) return;
      const link = await this.link(user.id, 'RESET_PASSWORD', RESET_TTL_MS, '/reset-password');
      await this.mailer.send({
        to: user.email,
        subject: 'Reset your Stubly password',
        text: `Hi ${user.name},\n\nSomeone (hopefully you) asked to reset your Stubly password. Choose a new one here:\n${link}\n\nThe link works for 1 hour, once. If it wasn't you, ignore this email: your password stays the same.`,
      });
    } catch (err) {
      this.log?.error({ err }, 'Could not send the password reset email');
    }
  }

  /** Sets the new password and ends every session, so a thief who had one is out. */
  async resetPassword(token: string, password: string): Promise<void> {
    const now = this.clock.now();
    const userId = await this.emailTokens.consume(hashToken(token), 'RESET_PASSWORD', now);
    if (!userId) throw invalid();
    await this.users.setPasswordHash(userId, await this.hasher.hash(password));
    await this.users.markEmailVerified(userId, now); // the link proved they own the address
    await this.sessions.revokeAllForUser(userId);
  }

  private async link(
    userId: string,
    purpose: EmailTokenPurpose,
    ttlMs: number,
    path: string,
  ): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    const now = this.clock.now();
    await this.emailTokens.create({
      tokenHash: hashToken(token),
      userId,
      purpose,
      expiresAt: new Date(now.getTime() + ttlMs),
      now,
    });
    return `${this.appUrl}${path}?token=${token}`;
  }
}
