import { z } from 'zod';

/** The placeholder from .env.example: fine locally, never in production. */
const EXAMPLE_JWT_SECRET = 'change-me-to-a-long-random-string';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
    JWT_EXPIRES_IN: z
      .string()
      .regex(/^\d+[smhd]$/, 'JWT_EXPIRES_IN must look like 15m, 1h or 7d')
      .default('1h'),
    /** Lifetime of "remember me" logins. */
    JWT_REMEMBER_EXPIRES_IN: z
      .string()
      .regex(/^\d+[smhd]$/, 'JWT_REMEMBER_EXPIRES_IN must look like 7d or 30d')
      .default('30d'),
    CORS_ORIGIN: z.string().default('http://localhost:5173'),
    BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
    /** Login/register attempts allowed per IP per window (brute-force protection). */
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(20),
    AUTH_RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().int().min(1).default(15),
    /** Folder of the built web app (apps/web/dist). When set, the API serves the SPA too. */
    WEB_DIST_DIR: z.string().trim().min(1).optional(),
  })
  .refine((env) => !(env.NODE_ENV === 'production' && env.JWT_SECRET === EXAMPLE_JWT_SECRET), {
    path: ['JWT_SECRET'],
    message: 'JWT_SECRET must be changed from the example value in production',
  });

export interface Config {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  jwtRememberExpiresIn: string;
  corsOrigins: string[];
  bcryptRounds: number;
  authRateLimit: { windowMs: number; limit: number };
  webDistDir?: string;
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
  return {
    nodeEnv: e.NODE_ENV,
    port: e.PORT,
    databaseUrl: e.DATABASE_URL,
    jwtSecret: e.JWT_SECRET,
    jwtExpiresIn: e.JWT_EXPIRES_IN,
    jwtRememberExpiresIn: e.JWT_REMEMBER_EXPIRES_IN,
    corsOrigins: e.CORS_ORIGIN.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    bcryptRounds: e.BCRYPT_ROUNDS,
    authRateLimit: {
      windowMs: e.AUTH_RATE_LIMIT_WINDOW_MINUTES * 60_000,
      limit: e.AUTH_RATE_LIMIT_MAX,
    },
    ...(e.WEB_DIST_DIR && { webDistDir: e.WEB_DIST_DIR }),
  };
}
