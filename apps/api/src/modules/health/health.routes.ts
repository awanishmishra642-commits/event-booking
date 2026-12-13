import { Router } from 'express';

/** Resolves when the database answers; rejects otherwise. */
export type HealthCheck = () => Promise<unknown>;

/**
 * Health probe for the platform and uptime monitors: 200 when the app can reach its
 * database, else 503 so the platform can restart it or hold traffic back.
 */
export function healthRouter(check: HealthCheck): Router {
  return Router().get('/health', async (_req, res) => {
    try {
      await check();
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'unavailable', database: 'down' });
    }
  });
}
