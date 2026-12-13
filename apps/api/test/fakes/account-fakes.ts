import type {
  EmailTokenPurpose,
  EmailTokenRepository,
  NewEmailToken,
} from '../../src/modules/account/email-token.repository.js';
import type { Email, Mailer } from '../../src/modules/account/mailer.js';

/** In-memory EmailTokenRepository; each method is atomic in single-threaded JS. */
export class InMemoryEmailTokenRepository implements EmailTokenRepository {
  private readonly tokens: (NewEmailToken & { usedAt: Date | null })[] = [];

  async create(token: NewEmailToken): Promise<void> {
    this.tokens.push({ ...token, usedAt: null });
  }

  async consume(tokenHash: string, purpose: EmailTokenPurpose, now: Date): Promise<string | null> {
    const token = this.tokens.find(
      (t) => t.tokenHash === tokenHash && t.purpose === purpose && !t.usedAt && t.expiresAt > now,
    );
    if (!token) return null;
    token.usedAt = now;
    return token.userId;
  }
}

/** Keeps every email instead of sending it. Set `failNext` to make the next send fail. */
export class RecordingMailer implements Mailer {
  readonly sent: Email[] = [];
  failNext = false;

  async send(email: Email): Promise<void> {
    if (this.failNext) {
      this.failNext = false;
      throw new Error('mail server down');
    }
    this.sent.push(email);
  }
}
