import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';

/** Only accept short, log-safe ids from clients; anything else gets a fresh UUID. */
const SAFE_ID = /^[\w.-]{1,128}$/;

/**
 * Gives every request an id (the client's `x-request-id` if it is safe, otherwise a UUID)
 * and returns it in the response header, so client reports can be matched to server logs.
 */
export const requestId: RequestHandler = (req, res, next) => {
  const incoming = req.get('x-request-id');
  const id = incoming && SAFE_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader('x-request-id', id);
  next();
};
