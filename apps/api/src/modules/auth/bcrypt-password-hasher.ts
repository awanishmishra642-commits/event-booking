import bcrypt from 'bcryptjs';
import type { PasswordHasher } from './auth.types.js';

/** bcrypt with a configurable cost factor (BCRYPT_ROUNDS). Salt is generated per hash. */
export class BcryptPasswordHasher implements PasswordHasher {
  constructor(private readonly rounds: number) {}

  hash(plain: string): Promise<string> {
    return bcrypt.hash(plain, this.rounds);
  }

  verify(plain: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plain, hash);
  }
}
