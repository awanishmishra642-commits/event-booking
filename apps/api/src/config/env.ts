import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  /** Lifetime of a normal login (its cookie also ends when the browser closes). */
  SESSION_TTL: z
    .string()
    .regex(/^\d+[smhd]$/, 'SESSION_TTL must look like 30m, 12h or 1d')
    .default('12h'),
  /** Lifetime of "remember me" logins. */
  SESSION_REMEMBER_TTL: z
    .string()
    .regex(/^\d+[smhd]$/, 'SESSION_REMEMBER_TTL must look like 7d or 30d')
    .default('30d'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  /** Login/register attempts allowed per IP per window (brute-force protection). */
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(20),
  AUTH_RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().int().min(1).default(15),
  /** Bookings, cancellations, support messages and feedback per customer per window. */
  ACTION_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(30),
  ACTION_RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().int().min(1).default(10),
  /** Support requests a customer may open per hour. */
  SUPPORT_REQUEST_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(5),
  /** Resend API key. Without it, emails are only logged (and not required). */
  RESEND_API_KEY: z.string().trim().min(1).optional(),
  MAIL_FROM: z.string().trim().min(3).default('Stubly <onboarding@resend.dev>'),
  /** Public address of the web app, used in email links. Defaults to the first CORS origin. */
  APP_URL: z.url().optional(),
  /** Customers must confirm their email before booking. Defaults to on when email is set up. */
  REQUIRE_EMAIL_VERIFICATION: z.enum(['true', 'false']).optional(),
  /** Folder of the built web app (apps/web/dist). When set, the API serves the SPA too. */
  WEB_DIST_DIR: z.string().trim().min(1).optional(),
});

export interface Config {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  databaseUrl: string;
  sessionTtl: string;
  sessionRememberTtl: string;
  /** Session cookies are HTTPS-only (Secure) in production. */
  secureCookies: boolean;
  corsOrigins: string[];
  bcryptRounds: number;
  authRateLimit: { windowMs: number; limit: number };
  actionRateLimit: { windowMs: number; limit: number };
  supportRequestRateLimit: { windowMs: number; limit: number };
  webDistDir?: string;
  appUrl: string;
  mail: { from: string; apiKey?: string };
  requireVerifiedEmail: boolean;
}

/**
 * Validates environment variables once, at startup, and returns typed config.
 * Fails fast with every problem listed, rather than crashing later mid-request.
 */
export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }

  const e = parsed.data;
  const corsOrigins = e.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return {
    nodeEnv: e.NODE_ENV,
    port: e.PORT,
    databaseUrl: e.DATABASE_URL,
    sessionTtl: e.SESSION_TTL,
    sessionRememberTtl: e.SESSION_REMEMBER_TTL,
    secureCookies: e.NODE_ENV === 'production',
    corsOrigins,
    bcryptRounds: e.BCRYPT_ROUNDS,
    authRateLimit: {
      windowMs: e.AUTH_RATE_LIMIT_WINDOW_MINUTES * 60_000,
      limit: e.AUTH_RATE_LIMIT_MAX,
    },
    actionRateLimit: {
      windowMs: e.ACTION_RATE_LIMIT_WINDOW_MINUTES * 60_000,
      limit: e.ACTION_RATE_LIMIT_MAX,
    },
    supportRequestRateLimit: { windowMs: 60 * 60_000, limit: e.SUPPORT_REQUEST_RATE_LIMIT_MAX },
    ...(e.WEB_DIST_DIR && { webDistDir: e.WEB_DIST_DIR }),
    appUrl: (e.APP_URL ?? corsOrigins[0] ?? 'http://localhost:5173').replace(/\/+$/, ''),
    mail: { from: e.MAIL_FROM, ...(e.RESEND_API_KEY && { apiKey: e.RESEND_API_KEY }) },
    requireVerifiedEmail: e.REQUIRE_EMAIL_VERIFICATION
      ? e.REQUIRE_EMAIL_VERIFICATION === 'true'
      : Boolean(e.RESEND_API_KEY),
  };
}
