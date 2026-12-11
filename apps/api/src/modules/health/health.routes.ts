import { Router } from 'express';

/** Liveness probe for load balancers and uptime monitors. */
export const healthRouter = Router().get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});
