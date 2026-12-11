import type { RequestHandler } from 'express';
import type { z } from 'zod';
import { AppError } from '../errors/app-error.js';

/** Converts zod issues into `[{ field, message }]`, the shape the frontend maps onto form fields. */
export function toFieldErrors(error: z.ZodError): { field: string; message: string }[] {
  return error.issues.map((issue) => ({
    field: issue.path.map(String).join('.') || 'body',
    message: issue.message,
  }));
}

/**
 * Validates `req.body` against a zod schema and replaces it with the parsed result
 * (trimmed strings, unknown keys such as `role` stripped). Rejects with 400 VALIDATION_ERROR.
 */
export function validateBody<T extends z.ZodType>(schema: T): RequestHandler {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      throw new AppError('VALIDATION_ERROR', 'Request validation failed', {
        fields: toFieldErrors(parsed.error),
      });
    }
    req.body = parsed.data;
    next();
  };
}
