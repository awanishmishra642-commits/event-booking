import type { TokenPayload } from '../modules/auth/auth.types.js';

declare global {
  namespace Express {
    interface Request {
      /** Set by requireAuth once the bearer token has been verified. */
      auth?: TokenPayload;
    }
  }
}

export {};
