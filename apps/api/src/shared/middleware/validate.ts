import type { RequestHandler } from 'express';
import { z } from 'zod';
import { AppError } from '../errors/app-error.js';

/** Converts zod issues into `[{ field, message }]`, the shape the frontend maps onto form fields. */
export function toFieldErrors(error: z.ZodError): { field: string; message: string }[] {
  return error.issues.map((issue) => ({
    field: issue.path.map(String).join('.') || 'body',
    message: issue.message,
  }));
}

/** Parses `data` with `schema`, or throws 400 VALIDATION_ERROR with field errors. */
export function parseOrThrow<T extends z.ZodType>(schema: T, data: unknown): z.output<T> {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new AppError('VALIDATION_ERROR', 'Request validation failed', {
      fields: toFieldErrors(parsed.error),
    });
  }
  return parsed.data;
}

const uuid = z.uuid();

/** A malformed id can't match any record, so it is a 404 rather than a database error. */
export function parseIdOr404(raw: string | undefined, notFoundMessage: string): string {
  if (!raw || !uuid.safeParse(raw).success) throw new AppError('NOT_FOUND', notFoundMessage);
  return raw;
}

/**
 * Validates `req.body` against a zod schema and replaces it with the parsed result
 * (trimmed strings, unknown keys such as `role` stripped). Rejects with 400 VALIDATION_ERROR.
 */
export function validateBody<T extends z.ZodType>(schema: T): RequestHandler {
  return (req, _res, next) => {
    req.body = parseOrThrow(schema, req.body ?? {});
    next();
  };
}
