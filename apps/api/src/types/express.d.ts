import type { TokenPayload } from '../modules/auth/auth.types.js';

declare global {
  namespace Express {
    interface Request {
      /** Set by requireAuth once the session has been verified. */
      auth?: TokenPayload;
    }
  }
}

export {};
