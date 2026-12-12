import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config/env.js';

const validEnv = {
  DATABASE_URL: 'postgresql://booking:booking@localhost:5432/event_booking',
  JWT_SECRET: 'a'.repeat(32),
};

describe('loadConfig', () => {
  it('parses a minimal valid environment and fills in defaults', () => {
    const config = loadConfig(validEnv);

    expect(config).toEqual({
      nodeEnv: 'development',
      port: 4000,
      databaseUrl: validEnv.DATABASE_URL,
      jwtSecret: validEnv.JWT_SECRET,
      jwtExpiresIn: '1h',
      jwtRememberExpiresIn: '30d',
      corsOrigins: ['http://localhost:5173'],
      bcryptRounds: 12,
      authRateLimit: { windowMs: 15 * 60_000, limit: 20 },
    });
  });

  it('lets the login/register rate limit be tuned per environment', () => {
    const config = loadConfig({
      ...validEnv,
      AUTH_RATE_LIMIT_MAX: '500',
      AUTH_RATE_LIMIT_WINDOW_MINUTES: '1',
    });

    expect(config.authRateLimit).toEqual({ windowMs: 60_000, limit: 500 });
  });

  it('rejects a rate limit that is not a positive whole number', () => {
    expect(() => loadConfig({ ...validEnv, AUTH_RATE_LIMIT_MAX: '0' })).toThrow(
      /AUTH_RATE_LIMIT_MAX/,
    );
  });

  it('coerces numeric settings from strings', () => {
    const config = loadConfig({ ...validEnv, PORT: '8080', BCRYPT_ROUNDS: '10' });

    expect(config.port).toBe(8080);
    expect(config.bcryptRounds).toBe(10);
  });

  it('splits a comma-separated CORS_ORIGIN into a trimmed list', () => {
    const config = loadConfig({
      ...validEnv,
      CORS_ORIGIN: 'http://localhost:5173, https://tickets.example.com',
    });

    expect(config.corsOrigins).toEqual(['http://localhost:5173', 'https://tickets.example.com']);
  });

  it.each([
    ['DATABASE_URL is missing', { JWT_SECRET: validEnv.JWT_SECRET }, 'DATABASE_URL'],
    ['JWT_SECRET is shorter than 32 chars', { ...validEnv, JWT_SECRET: 'short' }, 'JWT_SECRET'],
    ['PORT is not a number', { ...validEnv, PORT: 'eighty' }, 'PORT'],
    ['PORT is out of range', { ...validEnv, PORT: '70000' }, 'PORT'],
    ['JWT_EXPIRES_IN has no unit', { ...validEnv, JWT_EXPIRES_IN: '60' }, 'JWT_EXPIRES_IN'],
    ['NODE_ENV is unknown', { ...validEnv, NODE_ENV: 'staging' }, 'NODE_ENV'],
  ])('fails fast when %s, naming the bad variable', (_case, env, variable) => {
    expect(() => loadConfig(env)).toThrow(new RegExp(`Invalid environment.*${variable}`, 's'));
  });

  it('refuses the example JWT secret in production', () => {
    const env = {
      ...validEnv,
      NODE_ENV: 'production',
      JWT_SECRET: 'change-me-to-a-long-random-string',
    };

    expect(() => loadConfig(env)).toThrow(/JWT_SECRET/);
  });

  it('reads WEB_DIST_DIR so the API can also serve the built web app', () => {
    expect(loadConfig(validEnv).webDistDir).toBeUndefined();
    expect(loadConfig({ ...validEnv, WEB_DIST_DIR: '/app/apps/web/dist' }).webDistDir).toBe(
      '/app/apps/web/dist',
    );
  });
});
