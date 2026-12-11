import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError } from '../errors/app-error.js';

/** Turns any request that reached the end of the router chain into a 404 AppError. */
export const notFound: RequestHandler = (req) => {
  throw new AppError('NOT_FOUND', 404, `Route ${req.method} ${req.originalUrl} not found`);
};

/** True for the error express.json() raises when the body is not parseable JSON. */
function isJsonParseError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    (err as { type: unknown }).type === 'entity.parse.failed'
  );
}

/**
 * Last middleware in the chain: renders every error in one consistent shape.
 * Unexpected errors are logged in full but never leaked to the client.
 */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  let appError: AppError;

  if (err instanceof AppError) {
    appError = err;
  } else if (isJsonParseError(err)) {
    appError = new AppError('VALIDATION_ERROR', 400, 'Request body is not valid JSON');
  } else {
    req.log?.error({ err }, 'Unhandled error');
    appError = new AppError('INTERNAL_ERROR', 500, 'Something went wrong');
  }

  const { code, message, details } = appError;
  res.status(appError.status).json({
    error: details ? { code, message, details } : { code, message },
    requestId: res.getHeader('x-request-id'),
  });
};
