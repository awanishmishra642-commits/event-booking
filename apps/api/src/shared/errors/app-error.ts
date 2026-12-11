/**
 * An expected, client-facing error. Services throw these; the error handler
 * turns them into `{ error: { code, message, details? } }` with `status`.
 * Anything that is *not* an AppError is treated as a bug and hidden behind a 500.
 */
export class AppError extends Error {
  override readonly name = 'AppError';
  readonly code: string;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(code: string, status: number, message: string, details?: Record<string, unknown>) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}
