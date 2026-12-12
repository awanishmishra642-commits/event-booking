import { Router } from 'express';
import type { GeoService } from './geo.service.js';
import type { RatesService } from './rates.service.js';

/**
 * Public endpoints the web app uses to show local currency and time.
 * No login needed: visitors see prices before they sign in.
 */
export function localeRouter(geo: GeoService, rates: RatesService): Router {
  const router = Router();

  router.get('/locale', async (req, res) => {
    // Per visitor: browsers may keep it for an hour, shared caches must not.
    res.set('Cache-Control', 'private, max-age=3600');
    res.json(await geo.locate(req.ip ?? ''));
  });

  router.get('/rates', async (_req, res) => {
    res.set('Cache-Control', 'public, max-age=3600');
    res.json(await rates.current());
  });

  return router;
}
