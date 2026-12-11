import { defineConfig } from 'prisma/config';

// Prisma 7 no longer reads .env by itself; load it if present (CI passes real env vars).
try {
  process.loadEnvFile();
} catch {
  /* no .env file: rely on the environment */
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // Fallback lets `prisma generate` run without a database (e.g. in CI lint jobs).
    url: process.env.DATABASE_URL ?? 'postgresql://booking:booking@localhost:5432/event_booking',
  },
});
