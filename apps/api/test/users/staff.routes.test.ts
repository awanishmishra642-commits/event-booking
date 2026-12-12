import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { AS_ADMIN, AS_USER, buildTestApp } from '../helpers/test-app.js';

const AS_SUPPORT = { Authorization: 'Bearer token:support-1:SUPPORT' };
const agent = { name: 'Sam Support', email: 'Sam@Example.com', password: 'Supp0rt-pass' };

describe('/api/admin/staff (admins manage support staff)', () => {
  let ctx: ReturnType<typeof buildTestApp>;

  beforeEach(() => {
    ctx = buildTestApp();
  });

  it('lets an admin create a support account that can then log in', async () => {
    const res = await request(ctx.app).post('/api/admin/staff').set(AS_ADMIN).send(agent);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      name: 'Sam Support',
      email: 'sam@example.com',
      role: 'SUPPORT',
      createdAt: expect.any(String),
    });
    const login = await request(ctx.app)
      .post('/api/auth/login')
      .send({ email: 'sam@example.com', password: agent.password });
    expect(login.body.user.role).toBe('SUPPORT');
  });

  it('is admin-only', async () => {
    for (const as of [AS_USER, AS_SUPPORT]) {
      expect((await request(ctx.app).post('/api/admin/staff').set(as).send(agent)).status).toBe(
        403,
      );
      expect((await request(ctx.app).get('/api/admin/staff').set(as)).status).toBe(403);
    }
  });

  it('validates like registration and rejects a taken email', async () => {
    const bad = await request(ctx.app)
      .post('/api/admin/staff')
      .set(AS_ADMIN)
      .send({ ...agent, password: 'short' });
    expect(bad.status).toBe(400);

    await request(ctx.app).post('/api/admin/staff').set(AS_ADMIN).send(agent);
    const taken = await request(ctx.app).post('/api/admin/staff').set(AS_ADMIN).send(agent);
    expect(taken.status).toBe(409);
    expect(taken.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('lists admins and support staff, not customers', async () => {
    await request(ctx.app)
      .post('/api/auth/register')
      .send({ name: 'Customer', email: 'c@example.com', password: 'Cust0mer-pass' });
    await request(ctx.app).post('/api/admin/staff').set(AS_ADMIN).send(agent);

    const res = await request(ctx.app).get('/api/admin/staff').set(AS_ADMIN);

    expect(res.status).toBe(200);
    expect(res.body.data.map((u: { email: string; role: string }) => [u.email, u.role])).toEqual([
      ['sam@example.com', 'SUPPORT'],
    ]);
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
  });
});
