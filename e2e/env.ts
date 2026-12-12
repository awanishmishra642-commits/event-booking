/**
 * Settings for the E2E stack. Everything here is a throwaway value for a local,
 * disposable test database: none of it is used anywhere else.
 */
export const E2E = {
  apiPort: 4100,
  webPort: 5174,
  databaseUrl:
    process.env.E2E_DATABASE_URL ?? 'postgresql://booking:booking@localhost:5433/event_booking_e2e',
  jwtSecret: 'e2e-only-jwt-secret-not-used-anywhere-else',
  admin: { name: 'E2E Admin', email: 'e2e-admin@example.test', password: 'e2e-Admin-pass-123' },
} as const;

export const API_URL = `http://localhost:${E2E.apiPort}`;
export const WEB_URL = `http://localhost:${E2E.webPort}`;
