import { execSync } from 'node:child_process';

/** Applies all migrations to the test database once, before any integration test runs. */
export default function setup(): void {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    console.warn('[integration] TEST_DATABASE_URL not set: integration tests will be skipped.');
    return;
  }
  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: url },
  });
}
