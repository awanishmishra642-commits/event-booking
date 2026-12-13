import { isUniqueViolation, type Database } from '../../shared/db/prisma.js';
import { AppError } from '../../shared/errors/app-error.js';
import type { Role } from '../auth/auth.types.js';
import type { NewUser, UserRecord, UserRepository } from './user.repository.js';

const userFields = {
  id: true,
  name: true,
  email: true,
  passwordHash: true,
  role: true,
  emailVerifiedAt: true,
  createdAt: true,
} as const;

/** PostgreSQL-backed UserRepository. */
export class PrismaUserRepository implements UserRepository {
  constructor(private readonly db: Database) {}

  findByEmail(email: string): Promise<UserRecord | null> {
    return this.db.user.findUnique({ where: { email }, select: userFields });
  }

  findById(id: string): Promise<UserRecord | null> {
    return this.db.user.findUnique({ where: { id }, select: userFields });
  }

  async create(data: NewUser): Promise<UserRecord> {
    try {
      return await this.db.user.create({ data, select: userFields });
    } catch (err) {
      // Two registrations can pass the service's "email free?" check at the same time;
      // the unique index is the real guarantee.
      if (isUniqueViolation(err)) throw new AppError('EMAIL_TAKEN', 'Email is already registered');
      throw err;
    }
  }

  async setRole(id: string, role: Role): Promise<UserRecord | null> {
    const { count } = await this.db.user.updateMany({ where: { id }, data: { role } });
    return count ? this.findById(id) : null;
  }

  async markEmailVerified(id: string, at: Date): Promise<void> {
    // Keep the first verification time.
    await this.db.user.updateMany({
      where: { id, emailVerifiedAt: null },
      data: { emailVerifiedAt: at },
    });
  }

  async setPasswordHash(id: string, passwordHash: string): Promise<void> {
    await this.db.user.updateMany({ where: { id }, data: { passwordHash } });
  }

  listByRoles(roles: Role[]): Promise<UserRecord[]> {
    return this.db.user.findMany({
      where: { role: { in: roles } },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      select: userFields,
    });
  }
}
