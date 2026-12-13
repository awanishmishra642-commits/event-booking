import type { Database } from '../../shared/db/prisma.js';
import type { Role } from './auth.types.js';
import type { NewSession, SessionRepository } from './session.repository.js';

/** PostgreSQL-backed SessionRepository. */
export class PrismaSessionRepository implements SessionRepository {
  constructor(private readonly db: Database) {}

  async create({ tokenHash, userId, expiresAt, now }: NewSession): Promise<void> {
    await this.db.$transaction([
      // Housekeeping: logins are rare enough that tidying up here costs nothing.
      this.db.session.deleteMany({ where: { expiresAt: { lt: now } } }),
      this.db.session.create({ data: { tokenHash, userId, expiresAt, createdAt: now } }),
    ]);
  }

  async findActive(tokenHash: string, now: Date): Promise<{ userId: string; role: Role } | null> {
    const session = await this.db.session.findUnique({
      where: { tokenHash },
      select: { userId: true, expiresAt: true, revokedAt: true, user: { select: { role: true } } },
    });
    if (!session || session.revokedAt || session.expiresAt <= now) return null;
    return { userId: session.userId, role: session.user.role };
  }

  async revoke(tokenHash: string, now: Date): Promise<void> {
    await this.db.session.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: now },
    });
  }

  async revokeAllForUser(userId: string, now: Date): Promise<void> {
    await this.db.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now },
    });
  }
}
