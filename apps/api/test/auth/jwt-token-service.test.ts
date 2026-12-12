import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { JwtTokenService } from '../../src/modules/auth/jwt-token-service.js';
import { AppError } from '../../src/shared/errors/app-error.js';
import { FixedClock } from '../helpers/fixed-clock.js';

const SECRET = 'x'.repeat(32);
const START = new Date('2030-01-01T10:00:00Z');

function makeService(clock = new FixedClock(START), secret = SECRET) {
  return new JwtTokenService({ secret, expiresIn: '1h', clock });
}

async function expectUnauthenticated(promise: Promise<unknown>) {
  await expect(promise).rejects.toBeInstanceOf(AppError);
  await expect(promise).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
}

describe('JwtTokenService', () => {
  it('round-trips the user id and role', async () => {
    const service = makeService();

    const token = await service.sign({ userId: 'user-1', role: 'ADMIN' });

    await expect(service.verify(token)).resolves.toEqual({ userId: 'user-1', role: 'ADMIN' });
  });

  it('accepts a token just before it expires', async () => {
    const clock = new FixedClock(START);
    const service = makeService(clock);
    const token = await service.sign({ userId: 'user-1', role: 'USER' });

    clock.advanceBy({ minutes: 59 });

    await expect(service.verify(token)).resolves.toMatchObject({ userId: 'user-1' });
  });

  it('issues long-lived tokens when the user chooses "remember me"', async () => {
    const clock = new FixedClock(START);
    const service = new JwtTokenService({
      secret: SECRET,
      expiresIn: '1h',
      rememberExpiresIn: '30d',
      clock,
    });
    const token = await service.sign({ userId: 'user-1', role: 'USER' }, { remember: true });

    clock.advanceBy({ hours: 29 * 24 });
    await expect(service.verify(token)).resolves.toMatchObject({ userId: 'user-1' });

    clock.advanceBy({ hours: 2 * 24 });
    await expectUnauthenticated(service.verify(token));
  });

  it('rejects an expired token', async () => {
    const clock = new FixedClock(START);
    const service = makeService(clock);
    const token = await service.sign({ userId: 'user-1', role: 'USER' });

    clock.advanceBy({ minutes: 61 });

    await expectUnauthenticated(service.verify(token));
  });

  it('rejects a token signed with a different secret', async () => {
    const token = await makeService(undefined, 'y'.repeat(32)).sign({
      userId: 'user-1',
      role: 'ADMIN',
    });

    await expectUnauthenticated(makeService().verify(token));
  });

  it('rejects a tampered token (role escalated in the payload)', async () => {
    const service = makeService();
    const [header, , signature] = (await service.sign({ userId: 'u', role: 'USER' })).split('.');
    const forgedPayload = Buffer.from(JSON.stringify({ sub: 'u', role: 'ADMIN' })).toString(
      'base64url',
    );

    await expectUnauthenticated(service.verify(`${header}.${forgedPayload}.${signature}`));
  });

  it('rejects garbage', async () => {
    await expectUnauthenticated(makeService().verify('not-a-jwt'));
  });

  it('rejects a validly signed token with an unknown role', async () => {
    const token = await new SignJWT({ role: 'SUPERUSER' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('user-1')
      .setExpirationTime(Math.floor(START.getTime() / 1000) + 60)
      .sign(new TextEncoder().encode(SECRET));

    await expectUnauthenticated(makeService().verify(token));
  });
});
