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
