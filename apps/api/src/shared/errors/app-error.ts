import { ERROR_STATUS, type ErrorCode } from './error-codes.js';

/**
 * An expected, client-facing error. Services throw these; the error handler
 * turns them into `{ error: { code, message, details? } }`.
 * The HTTP status is derived from the code, so the two can never disagree.
 * Anything that is *not* an AppError is treated as a bug and hidden behind a 500.
 */
export class AppError extends Error {
  override readonly name = 'AppError';
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(code: ErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.code = code;
    this.status = ERROR_STATUS[code];
    this.details = details;
  }
}
