/**
 * Starts the real API for the E2E suite against a fresh database:
 * apply migrations, empty every table, seed the admin, then run the server.
 * Playwright launches this as a webServer and stops it when the run ends.
 */
import { execSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { E2E } from '../env.ts';

const apiDir = fileURLToPath(new URL('../../apps/api', import.meta.url));
const env = {
  ...process.env,
  NODE_ENV: 'test',
  PORT: String(E2E.apiPort),
  DATABASE_URL: E2E.databaseUrl,
  JWT_SECRET: E2E.jwtSecret,
  CORS_ORIGIN: `http://localhost:${E2E.webPort}`,
  BCRYPT_ROUNDS: '4', // fast hashing: this database is thrown away
  AUTH_RATE_LIMIT_MAX: '1000', // the suite registers many users from one IP
  ADMIN_NAME: E2E.admin.name,
  ADMIN_EMAIL: E2E.admin.email,
  ADMIN_PASSWORD: E2E.admin.password,
};
const run = (command: string) => execSync(command, { cwd: apiDir, env, stdio: 'inherit' });

run('npx prisma migrate deploy');

const db = new pg.Client({ connectionString: E2E.databaseUrl });
await db.connect();
await db.query('TRUNCATE bookings, events, users RESTART IDENTITY CASCADE');
await db.end();

run('npx tsx prisma/seed.ts');

const server = spawn('npx tsx src/server.ts', { cwd: apiDir, env, stdio: 'inherit', shell: true });
const stop = () => server.kill();
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
server.on('exit', (code) => process.exit(code ?? 0));
