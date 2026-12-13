import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config/env.js';

const validEnv = {
  DATABASE_URL: 'postgresql://booking:booking@localhost:5432/event_booking',
};

describe('loadConfig', () => {
  it('parses a minimal valid environment and fills in defaults', () => {
    const config = loadConfig(validEnv);

    expect(config).toEqual({
      nodeEnv: 'development',
      port: 4000,
      databaseUrl: validEnv.DATABASE_URL,
      sessionTtl: '12h',
      sessionRememberTtl: '30d',
      secureCookies: false,
      corsOrigins: ['http://localhost:5173'],
      bcryptRounds: 12,
      authRateLimit: { windowMs: 15 * 60_000, limit: 20 },
      actionRateLimit: { windowMs: 10 * 60_000, limit: 30 },
      supportRequestRateLimit: { windowMs: 60 * 60_000, limit: 5 },
      appUrl: 'http://localhost:5173',
      mail: { from: 'Stubly <onboarding@resend.dev>' },
      requireVerifiedEmail: false,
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

  it('lets the per-customer action limits be tuned', () => {
    const config = loadConfig({
      ...validEnv,
      ACTION_RATE_LIMIT_MAX: '100',
      ACTION_RATE_LIMIT_WINDOW_MINUTES: '5',
      SUPPORT_REQUEST_RATE_LIMIT_MAX: '2',
    });

    expect(config.actionRateLimit).toEqual({ windowMs: 5 * 60_000, limit: 100 });
    expect(config.supportRequestRateLimit).toEqual({ windowMs: 60 * 60_000, limit: 2 });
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
    ['DATABASE_URL is missing', {}, 'DATABASE_URL'],
    ['PORT is not a number', { ...validEnv, PORT: 'eighty' }, 'PORT'],
    ['PORT is out of range', { ...validEnv, PORT: '70000' }, 'PORT'],
    ['SESSION_TTL has no unit', { ...validEnv, SESSION_TTL: '60' }, 'SESSION_TTL'],
    ['NODE_ENV is unknown', { ...validEnv, NODE_ENV: 'staging' }, 'NODE_ENV'],
  ])('fails fast when %s, naming the bad variable', (_case, env, variable) => {
    expect(() => loadConfig(env)).toThrow(new RegExp(`Invalid environment.*${variable}`, 's'));
  });

  it('marks session cookies Secure in production (HTTPS only)', () => {
    expect(loadConfig({ ...validEnv, NODE_ENV: 'production' }).secureCookies).toBe(true);
  });

  it('turns on email (and requires verified addresses) when a Resend key is set', () => {
    const config = loadConfig({
      ...validEnv,
      RESEND_API_KEY: 're_123',
      MAIL_FROM: 'Stubly <tickets@stubly.example>',
      APP_URL: 'https://stubly.example/',
    });

    expect(config.mail).toEqual({ apiKey: 're_123', from: 'Stubly <tickets@stubly.example>' });
    expect(config.appUrl).toBe('https://stubly.example');
    expect(config.requireVerifiedEmail).toBe(true);
    expect(
      loadConfig({ ...validEnv, RESEND_API_KEY: 're_123', REQUIRE_EMAIL_VERIFICATION: 'false' })
        .requireVerifiedEmail,
    ).toBe(false);
  });

  it('reads session lifetimes', () => {
    const config = loadConfig({ ...validEnv, SESSION_TTL: '2h', SESSION_REMEMBER_TTL: '7d' });

    expect(config).toMatchObject({ sessionTtl: '2h', sessionRememberTtl: '7d' });
  });

  it('reads WEB_DIST_DIR so the API can also serve the built web app', () => {
    expect(loadConfig(validEnv).webDistDir).toBeUndefined();
    expect(loadConfig({ ...validEnv, WEB_DIST_DIR: '/app/apps/web/dist' }).webDistDir).toBe(
      '/app/apps/web/dist',
    );
  });
});
