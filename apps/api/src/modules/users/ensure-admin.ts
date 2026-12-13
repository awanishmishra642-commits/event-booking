import type { PasswordHasher } from '../auth/auth.types.js';
import type { UserRepository } from './user.repository.js';

export interface AdminInput {
  name: string;
  email: string;
  password: string;
}

/**
 * Makes sure an ADMIN account exists. Safe to run on every deploy.
 * It never promotes an existing USER: that would let anyone who registered
 * the admin email first become an admin.
 */
export async function ensureAdmin(
  users: UserRepository,
  hasher: PasswordHasher,
  { name, email, password }: AdminInput,
): Promise<'created' | 'already-exists'> {
  if (password.length < 8) throw new Error('Admin password must be at least 8 characters');

  const normalisedEmail = email.trim().toLowerCase();
  const existing = await users.findByEmail(normalisedEmail);
  if (existing?.role === 'ADMIN') return 'already-exists';
  if (existing) {
    throw new Error(`${normalisedEmail} is already registered as USER; refusing to promote it`);
  }

  await users.create({
    name: name.trim(),
    email: normalisedEmail,
    passwordHash: await hasher.hash(password),
    role: 'ADMIN',
    emailVerifiedAt: new Date(),
  });
  return 'created';
}
