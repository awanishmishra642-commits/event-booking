/**
 * Seeds the admin account from ADMIN_EMAIL / ADMIN_PASSWORD (and optional ADMIN_NAME).
 * Run with `npm run db:seed -w apps/api`. Idempotent, so it is safe on every deploy.
 */
import { loadConfig } from '../src/config/env.js';
import { BcryptPasswordHasher } from '../src/modules/auth/bcrypt-password-hasher.js';
import { ensureAdmin } from '../src/modules/users/ensure-admin.js';
import { PrismaUserRepository } from '../src/modules/users/prisma-user.repository.js';
import { createPrismaClient } from '../src/shared/db/prisma.js';

try {
  process.loadEnvFile();
} catch {
  /* rely on the environment */
}

const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME = 'Administrator' } = process.env;
if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error('ADMIN_EMAIL and ADMIN_PASSWORD must be set to seed the admin account.');
  process.exit(1);
}

const config = loadConfig();
const db = createPrismaClient(config.databaseUrl);

try {
  const outcome = await ensureAdmin(
    new PrismaUserRepository(db),
    new BcryptPasswordHasher(config.bcryptRounds),
    { name: ADMIN_NAME, email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  );
  console.log(`Admin ${ADMIN_EMAIL}: ${outcome}`);
} finally {
  await db.$disconnect();
}
