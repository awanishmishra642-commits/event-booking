import { describe, expect, it } from 'vitest';
import { BcryptPasswordHasher } from '../../src/modules/auth/bcrypt-password-hasher.js';

// 4 rounds keeps tests fast; production uses BCRYPT_ROUNDS (default 12).
const hasher = new BcryptPasswordHasher(4);

describe('BcryptPasswordHasher', () => {
  it('never returns the plain password', async () => {
    const hash = await hasher.hash('s3cret-Passw0rd');

    expect(hash).not.toContain('s3cret-Passw0rd');
    expect(hash).toMatch(/^\$2[aby]\$/);
  });

  it('salts every hash, so equal passwords give different hashes', async () => {
    const [a, b] = await Promise.all([hasher.hash('same'), hasher.hash('same')]);

    expect(a).not.toBe(b);
  });

  it('verifies the correct password and rejects a wrong one', async () => {
    const hash = await hasher.hash('s3cret-Passw0rd');

    await expect(hasher.verify('s3cret-Passw0rd', hash)).resolves.toBe(true);
    await expect(hasher.verify('wrong-password', hash)).resolves.toBe(false);
  });
});
