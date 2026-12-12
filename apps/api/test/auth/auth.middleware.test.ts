import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { requireAuth, requireRole } from '../../src/modules/auth/auth.middleware.js';
import { errorHandler } from '../../src/shared/middleware/error-handler.js';
import { FakeTokenService } from '../fakes/auth-fakes.js';

const tokens = new FakeTokenService();

/** Tiny app: /me needs any logged-in user, /admin needs ADMIN, /broken forgets requireAuth. */
function buildApp() {
  const app = express();
  app.get('/me', requireAuth(tokens), (req, res) => {
    res.json(req.auth);
  });
  app.get('/admin', requireAuth(tokens), requireRole('ADMIN'), (_req, res) => {
    res.json({ ok: true });
  });
  app.get('/staff', requireAuth(tokens), requireRole('ADMIN', 'SUPPORT'), (_req, res) => {
    res.json({ ok: true });
  });
  app.get('/broken', requireRole('ADMIN'), (_req, res) => {
    res.json({ ok: true });
  });
  app.use(errorHandler);
  return app;
}

describe('requireAuth', () => {
  const app = buildApp();

  it('responds 401 when there is no Authorization header', async () => {
    const res = await request(app).get('/me');

    expect(res.status).toBe(401);
    expect(res.body.error).toEqual({
      code: 'UNAUTHENTICATED',
      message: 'Missing or malformed Authorization header',
    });
  });

  it.each(['Basic dXNlcjpwYXNz', 'Bearer', 'Bearer ', 'token:u1:USER'])(
    'responds 401 for a malformed header (%s)',
    async (header) => {
      const res = await request(app).get('/me').set('Authorization', header);

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    },
  );

  it('responds 401 when the token is invalid', async () => {
    const res = await request(app).get('/me').set('Authorization', 'Bearer forged');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('exposes the verified user on req.auth for a valid token', async () => {
    const res = await request(app).get('/me').set('Authorization', 'Bearer token:u1:USER');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ userId: 'u1', role: 'USER' });
  });

  it('accepts the scheme in any case (RFC 7235)', async () => {
    const res = await request(app).get('/me').set('Authorization', 'bearer token:u1:USER');

    expect(res.status).toBe(200);
  });
});

describe('requireRole', () => {
  const app = buildApp();

  it('responds 403 FORBIDDEN for a USER on an admin route', async () => {
    const res = await request(app).get('/admin').set('Authorization', 'Bearer token:u1:USER');

    expect(res.status).toBe(403);
    expect(res.body.error).toEqual({ code: 'FORBIDDEN', message: 'Requires ADMIN role' });
  });

  it('lets an ADMIN through', async () => {
    const res = await request(app).get('/admin').set('Authorization', 'Bearer token:a1:ADMIN');

    expect(res.status).toBe(200);
  });

  it('accepts any of several roles (staff routes: ADMIN or SUPPORT)', async () => {
    const as = (role: string) =>
      request(app).get('/staff').set('Authorization', `Bearer token:x:${role}`);

    expect((await as('SUPPORT')).status).toBe(200);
    expect((await as('ADMIN')).status).toBe(200);
    const user = await as('USER');
    expect(user.status).toBe(403);
    expect(user.body.error.message).toBe('Requires ADMIN or SUPPORT role');
  });

  it('keeps SUPPORT out of admin-only routes', async () => {
    const res = await request(app).get('/admin').set('Authorization', 'Bearer token:s1:SUPPORT');

    expect(res.status).toBe(403);
  });

  it('fails closed (401) if a route forgot requireAuth', async () => {
    const res = await request(app).get('/broken');

    expect(res.status).toBe(401);
  });
});
