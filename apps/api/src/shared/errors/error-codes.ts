/**
 * Every error code the API can return, with its HTTP status.
 * Clients (including our React app) switch on `code`, never on `message`.
 * See PROJECT_PLAN.md §3.5 for the catalogue.
 */
export const ERROR_STATUS = {
  VALIDATION_ERROR: 400,
  INVALID_TOKEN: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  EMAIL_NOT_VERIFIED: 403,
  NOT_FOUND: 404,
  EMAIL_TAKEN: 409,
  EVENT_CODE_TAKEN: 409,
  INSUFFICIENT_SEATS: 409,
  TICKET_LIMIT_REACHED: 409,
  EVENT_ALREADY_STARTED: 409,
  BOOKING_ALREADY_CANCELLED: 409,
  SUPPORT_REQUEST_STATE: 409,
  IDEMPOTENCY_KEY_REUSED: 422,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
} as const satisfies Record<string, number>;

export type ErrorCode = keyof typeof ERROR_STATUS;
