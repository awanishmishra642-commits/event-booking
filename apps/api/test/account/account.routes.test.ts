import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { AS_ADMIN, buildTestApp } from '../helpers/test-app.js';

const AS_SUPPORT = { Authorization: 'Bearer token:support-1:SUPPORT' };
const alice = { name: 'Alice', email: 'alice@example.com', password: 'Sup3r-secret' };

/** Email side effects run after the response; let them finish. */
const settle = () => new Promise((resolve) => setImmediate(resolve));
const tokenIn = (text: string) => /token=([A-Za-z0-9_-]+)/.exec(text)?.[1];

describe('account emails', () => {
  let ctx: ReturnType<typeof buildTestApp>;

  const register = async () => {
    const res = await request(ctx.app).post('/api/auth/register').send(alice);
    await settle();
    return { res, asAlice: { Authorization: `Bearer ${res.body.token}` } };
  };
  const lastMailTo = (to: string) => ctx.mailer.sent.filter((m) => m.to === to).at(-1);

  beforeEach(() => {
    ctx = buildTestApp();
  });

  describe('verifying an email address', () => {
    it('sends a link at sign-up; opening it verifies the address', async () => {
      const { res, asAlice } = await register();
      expect(res.body.user.emailVerified).toBe(false);

      const mail = lastMailTo('alice@example.com')!;
      expect(mail.subject).toBe('Confirm your email for Stubly');
      expect(mail.text).toContain('http://localhost:5173/verify-email?token=');

      const verify = await request(ctx.app)
        .post('/api/auth/verify-email')
        .send({ token: tokenIn(mail.text) });
      expect(verify.status).toBe(200);
      expect(verify.body.user.emailVerified).toBe(true);
      const me = await request(ctx.app).get('/api/auth/me').set(asAlice);
      expect(me.body.user.emailVerified).toBe(true);
    });

    it('rejects a used, unknown or expired link', async () => {
      await register();
      const token = tokenIn(lastMailTo('alice@example.com')!.text);
      const verify = (t: string | undefined) =>
        request(ctx.app).post('/api/auth/verify-email').send({ token: t });

      expect((await verify(token)).status).toBe(200);
      const reused = await verify(token);
      expect(reused.status).toBe(400);
      expect(reused.body.error).toEqual({
        code: 'INVALID_TOKEN',
        message: 'This link is invalid or has expired. Ask for a new one.',
      });
      expect((await verify('nope')).status).toBe(400);

      await request(ctx.app)
        .post('/api/auth/register')
        .send({ ...alice, email: 'b@example.com' });
      await settle();
      ctx.clock.advanceBy({ hours: 25 });
      expect((await verify(tokenIn(lastMailTo('b@example.com')!.text))).status).toBe(400);
    });

    it('sends a new link on request, while the address is unverified', async () => {
      const { asAlice } = await register();

      const again = await request(ctx.app).post('/api/auth/resend-verification').set(asAlice);
      await settle();

      expect(again.status).toBe(202);
      expect(ctx.mailer.sent.filter((m) => m.to === alice.email)).toHaveLength(2);
      expect((await request(ctx.app).post('/api/auth/resend-verification')).status).toBe(401);
    });

    it('treats support agents created by an admin as verified', async () => {
      const res = await request(ctx.app)
        .post('/api/admin/staff')
        .set(AS_ADMIN)
        .send({ name: 'Sam', email: 'sam@example.com', password: 'Supp0rt-pass' });

      expect(res.body.emailVerified).toBe(true);
    });
  });

  describe('resetting a forgotten password', () => {
    it('emails a link; the new password works, the old one and old sessions do not', async () => {
      const { asAlice } = await register();

      const ask = await request(ctx.app)
        .post('/api/auth/forgot-password')
        .send({ email: 'ALICE@example.com' });
      await settle();
      expect(ask.status).toBe(202);
      const mail = lastMailTo(alice.email)!;
      expect(mail.subject).toBe('Reset your Stubly password');
      expect(mail.text).toContain('http://localhost:5173/reset-password?token=');

      const reset = await request(ctx.app)
        .post('/api/auth/reset-password')
        .send({ token: tokenIn(mail.text), password: 'Brand-new-pass1' });
      expect(reset.status).toBe(204);

      const login = (password: string) =>
        request(ctx.app).post('/api/auth/login').send({ email: alice.email, password });
      // Old sessions end (checked before logging in again: fake tokens repeat).
      expect((await request(ctx.app).get('/api/auth/me').set(asAlice)).status).toBe(401);
      expect((await login(alice.password)).status).toBe(401);
      const fresh = await login('Brand-new-pass1');
      expect(fresh.status).toBe(200);
      expect(fresh.body.user.emailVerified).toBe(true); // the link proved the address
    });

    it('answers the same for unknown emails, and sends nothing', async () => {
      const res = await request(ctx.app)
        .post('/api/auth/forgot-password')
        .send({ email: 'nobody@example.com' });
      await settle();

      expect(res.status).toBe(202);
      expect(ctx.mailer.sent).toEqual([]);
    });

    it('uses each link once, checks the new password, and expires after an hour', async () => {
      await register();
      const forgot = async () => {
        await request(ctx.app).post('/api/auth/forgot-password').send({ email: alice.email });
        await settle();
        return tokenIn(lastMailTo(alice.email)!.text);
      };
      const reset = (token: string | undefined, password = 'Brand-new-pass1') =>
        request(ctx.app).post('/api/auth/reset-password').send({ token, password });

      const token = await forgot();
      const weak = await reset(token, 'short');
      expect(weak.status).toBe(400);
      expect(weak.body.error.code).toBe('VALIDATION_ERROR');
      expect((await reset(token)).status).toBe(204);
      expect((await reset(token)).status).toBe(400);

      const late = await forgot();
      ctx.clock.advanceBy({ minutes: 61 });
      expect((await reset(late)).status).toBe(400);
    });
  });

  describe('when verified emails are required', () => {
    beforeEach(() => {
      ctx = buildTestApp({ requireVerifiedEmail: true });
    });

    it('lets a customer book and ask support only once their email is verified', async () => {
      const { asAlice } = await register();
      const event = await request(ctx.app).post('/api/events').set(AS_ADMIN).send({
        code: 'GIG',
        name: 'Gig',
        venue: 'Hall',
        category: 'CONCERT',
        startsAt: '2030-06-01T19:30:00Z',
        price: 100,
        seatsAvailable: 100,
      });
      const book = () =>
        request(ctx.app)
          .post(`/api/events/${event.body.id}/book`)
          .set(asAlice)
          .send({ tickets: 1 });
      const ask = () =>
        request(ctx.app)
          .post('/api/support/requests')
          .set(asAlice)
          .send({ kind: 'GENERAL', message: 'Hi' });

      const blocked = await book();
      expect(blocked.status).toBe(403);
      expect(blocked.body.error).toEqual({
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Please confirm your email address first. We sent you a link.',
      });
      expect((await ask()).status).toBe(403);

      await request(ctx.app)
        .post('/api/auth/verify-email')
        .send({ token: tokenIn(lastMailTo(alice.email)!.text) });
      expect((await book()).status).toBe(201);
      expect((await ask()).status).toBe(201);
    });

    it('never holds up staff', async () => {
      const res = await request(ctx.app).get('/api/support/requests').set(AS_SUPPORT);
      expect(res.status).toBe(200);
    });
  });
});
