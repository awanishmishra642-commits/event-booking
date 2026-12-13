import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from '../helpers/test-app.js';

describe('Auth routes', () => {
  let ctx: ReturnType<typeof buildTestApp>;

  beforeEach(() => {
    ctx = buildTestApp();
  });

  const alice = { name: 'Alice', email: 'alice@example.com', password: 'Sup3r-secret' };

  describe('POST /api/auth/register', () => {
    it('responds 201 with the public user and a token', async () => {
      const res = await request(ctx.app).post('/api/auth/register').send(alice);

      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        user: {
          id: expect.any(String),
          name: 'Alice',
          email: 'alice@example.com',
          role: 'USER',
          emailVerified: false,
          createdAt: expect.any(String),
        },
        token: expect.any(String),
      });
      expect(JSON.stringify(res.body)).not.toMatch(/password/i);
    });

    it('ignores a role sent by the client (no self-promotion to admin)', async () => {
      const res = await request(ctx.app)
        .post('/api/auth/register')
        .send({ ...alice, role: 'ADMIN' });

      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('USER');
    });

    it('responds 409 EMAIL_TAKEN for a duplicate email', async () => {
      await request(ctx.app).post('/api/auth/register').send(alice);

      const res = await request(ctx.app).post('/api/auth/register').send(alice);

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('EMAIL_TAKEN');
    });

    it.each([
      ['missing name', { email: alice.email, password: alice.password }, 'name'],
      ['blank name', { ...alice, name: '   ' }, 'name'],
      ['invalid email', { ...alice, email: 'not-an-email' }, 'email'],
      ['password under 8 chars', { ...alice, password: 'short' }, 'password'],
      ['password over 72 chars (bcrypt limit)', { ...alice, password: 'p'.repeat(73) }, 'password'],
      ['name of the wrong type', { ...alice, name: 42 }, 'name'],
    ])('responds 400 VALIDATION_ERROR for %s, naming the field', async (_case, body, field) => {
      const res = await request(ctx.app).post('/api/auth/register').send(body);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details.fields).toEqual(
        expect.arrayContaining([expect.objectContaining({ field, message: expect.any(String) })]),
      );
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await request(ctx.app).post('/api/auth/register').send(alice);
    });

    it('responds 200 with the public user and a token', async () => {
      const res = await request(ctx.app)
        .post('/api/auth/login')
        .send({ email: alice.email, password: alice.password });

      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe('alice@example.com');
      expect(res.body.token).toEqual(expect.any(String));
    });

    it('accepts rememberMe and issues a long-lived token', async () => {
      const res = await request(ctx.app)
        .post('/api/auth/login')
        .send({ email: alice.email, password: alice.password, rememberMe: true });

      expect(res.status).toBe(200);
      expect(res.body.token).toMatch(/:remember$/);
    });

    it('rejects a rememberMe that is not true or false', async () => {
      const res = await request(ctx.app)
        .post('/api/auth/login')
        .send({ email: alice.email, password: alice.password, rememberMe: 'yes' });

      expect(res.status).toBe(400);
      expect(res.body.error.details.fields[0].field).toBe('rememberMe');
    });

    it('responds 401 with a generic message for a wrong password', async () => {
      const res = await request(ctx.app)
        .post('/api/auth/login')
        .send({ email: alice.email, password: 'wrong-password' });

      expect(res.status).toBe(401);
      expect(res.body.error).toEqual({
        code: 'UNAUTHENTICATED',
        message: 'Invalid email or password',
      });
    });

    it('responds 400 when credentials are missing', async () => {
      const res = await request(ctx.app).post('/api/auth/login').send({});

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('CORS', () => {
    it('allows the configured frontend origin', async () => {
      const res = await request(ctx.app)
        .options('/api/auth/login')
        .set('Origin', 'http://localhost:5173')
        .set('Access-Control-Request-Method', 'POST');

      expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    });

    it('does not allow other origins', async () => {
      const res = await request(ctx.app)
        .options('/api/auth/login')
        .set('Origin', 'https://evil.example.com')
        .set('Access-Control-Request-Method', 'POST');

      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });
  });

  describe('sessions in an HttpOnly cookie', () => {
    const SITE = 'http://localhost:5173';
    const sessionCookie = (res: request.Response) =>
      ([] as string[])
        .concat(res.headers['set-cookie'] ?? [])
        .find((c) => c.startsWith('stubly_session='));
    /** "stubly_session=<value>", as the browser would send it back. */
    const pair = (res: request.Response) => sessionCookie(res)!.split(';')[0]!;
    const loginAs = (rememberMe = false) =>
      request(ctx.app)
        .post('/api/auth/login')
        .send({ email: alice.email, password: alice.password, rememberMe });

    beforeEach(async () => {
      await request(ctx.app).post('/api/auth/register').send(alice);
    });

    it('sets a cookie scripts cannot read: for this browser session, or 30 days', async () => {
      const cookie = sessionCookie(await loginAs())!;
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/SameSite=Lax/);
      expect(cookie).toMatch(/Path=\//);
      expect(cookie).not.toMatch(/Max-Age/);

      expect(sessionCookie(await loginAs(true))).toMatch(/Max-Age=2592000/);
    });

    it('starts a cookie session on sign-up too', async () => {
      const res = await request(ctx.app)
        .post('/api/auth/register')
        .send({ ...alice, email: 'new@example.com' });

      expect(sessionCookie(res)).toMatch(/HttpOnly/);
    });

    it('authenticates with the cookie alone', async () => {
      const cookie = pair(await loginAs());

      const me = await request(ctx.app).get('/api/auth/me').set('Cookie', cookie);

      expect(me.status).toBe(200);
      expect(me.body.user.email).toBe(alice.email);
    });

    it('logout ends the session: the cookie is cleared and stops working', async () => {
      const cookie = pair(await loginAs());

      const out = await request(ctx.app)
        .post('/api/auth/logout')
        .set('Cookie', cookie)
        .set('Origin', SITE);

      expect(out.status).toBe(204);
      expect(sessionCookie(out)).toMatch(/^stubly_session=;.*Expires=Thu, 01 Jan 1970/);
      expect((await request(ctx.app).get('/api/auth/me').set('Cookie', cookie)).status).toBe(401);
    });

    it('logout with a bearer token revokes that token', async () => {
      const { token } = (await loginAs()).body;
      const asAlice = { Authorization: `Bearer ${token}` };

      expect((await request(ctx.app).post('/api/auth/logout').set(asAlice)).status).toBe(204);
      expect((await request(ctx.app).get('/api/auth/me').set(asAlice)).status).toBe(401);
    });

    it('blocks cross-site writes that ride on the cookie', async () => {
      const cookie = pair(await loginAs());
      const ask = () => request(ctx.app).post('/api/support/requests').set('Cookie', cookie);
      const question = { kind: 'GENERAL', message: 'Is there parking?' };

      const evil = await ask().set('Origin', 'https://evil.example').send(question);
      expect(evil.status).toBe(403);
      expect(evil.body.error.code).toBe('FORBIDDEN');
      expect((await ask().send(question)).status).toBe(403); // no Origin or Referer
      expect((await ask().set('Origin', SITE).send(question)).status).toBe(201);
      expect((await ask().set('Referer', `${SITE}/support`).send(question)).status).toBe(201);

      // A bearer token is never sent by the browser on its own, so it is not at risk.
      const { token } = (await loginAs()).body;
      const bearer = await request(ctx.app)
        .post('/api/support/requests')
        .set({ Authorization: `Bearer ${token}`, Origin: 'https://evil.example' })
        .send(question);
      expect(bearer.status).toBe(201);
    });
  });
});

describe('GET /api/auth/me', () => {
  it('returns the current user profile for a valid token', async () => {
    const ctx = buildTestApp();
    const { body } = await request(ctx.app)
      .post('/api/auth/register')
      .send({ name: 'Alice', email: 'alice@example.com', password: 'Sup3r-secret' });

    const res = await request(ctx.app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${body.token}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user: body.user });
  });

  it('responds 401 without a token', async () => {
    const res = await request(buildTestApp().app).get('/api/auth/me');

    expect(res.status).toBe(401);
  });

  it('responds 401 when the token belongs to a user that no longer exists', async () => {
    const res = await request(buildTestApp().app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer token:deleted-user:USER');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });
});

describe('auth rate limiting', () => {
  const credentials = { email: 'alice@example.com', password: 'guess-1234' };

  it('responds 429 RATE_LIMITED once an IP exceeds the auth limit', async () => {
    const { app } = buildTestApp({ authRateLimit: { windowMs: 60_000, limit: 3 } });
    for (let i = 0; i < 3; i++) {
      await request(app).post('/api/auth/login').send(credentials);
    }

    const res = await request(app).post('/api/auth/login').send(credentials);

    expect(res.status).toBe(429);
    expect(res.body.error).toEqual({
      code: 'RATE_LIMITED',
      message: 'Too many attempts, please try again later',
    });
    expect(res.headers['retry-after']).toBeDefined();
  });

  it('does not rate limit the health check', async () => {
    const { app } = buildTestApp({ authRateLimit: { windowMs: 60_000, limit: 1 } });

    for (let i = 0; i < 3; i++) {
      expect((await request(app).get('/health')).status).toBe(200);
    }
  });
});
