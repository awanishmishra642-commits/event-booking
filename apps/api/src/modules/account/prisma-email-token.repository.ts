import type { Database } from '../../shared/db/prisma.js';
import type {
  EmailTokenPurpose,
  EmailTokenRepository,
  NewEmailToken,
} from './email-token.repository.js';

/** PostgreSQL-backed EmailTokenRepository. */
export class PrismaEmailTokenRepository implements EmailTokenRepository {
  constructor(private readonly db: Database) {}

  async create({ tokenHash, userId, purpose, expiresAt, now }: NewEmailToken): Promise<void> {
    await this.db.emailToken.create({
      data: { tokenHash, userId, purpose, expiresAt, createdAt: now },
    });
  }

  async consume(tokenHash: string, purpose: EmailTokenPurpose, now: Date): Promise<string | null> {
    // One conditional UPDATE: Postgres re-checks used_at after any wait, so one racer wins.
    const { count } = await this.db.emailToken.updateMany({
      where: { tokenHash, purpose, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (count === 0) return null;
    const token = await this.db.emailToken.findUnique({
      where: { tokenHash },
      select: { userId: true },
    });
    return token?.userId ?? null;
  }
}
