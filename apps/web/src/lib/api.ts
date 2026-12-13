/**
 * Typed fetch wrapper for the Stubly API.
 * - sends the session cookie (same origin), sends/receives JSON
 * - turns every failure into an ApiError the UI can show (field errors for forms)
 * - tells the app when the server ends the session (401)
 */

type Listener = () => void;
const listeners = new Set<Listener>();

/**
 * The session lives in an HttpOnly cookie the browser sends by itself, so no script (ours
 * or an injected one) can read it. The app only learns that it ended: a 401 from the API.
 */
export const session = {
  /** Called when the server says we are not (or no longer) logged in. Returns unsubscribe. */
  onEnded(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

interface FieldError {
  field: string;
  message: string;
}

export class ApiError extends Error {
  override readonly name = 'ApiError';

  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
    readonly requestId?: string,
  ) {
    super(message);
  }

  /** `{ email: 'Enter a valid email address' }`, ready to show next to form inputs. */
  get fieldErrors(): Record<string, string> {
    const fields = (this.details?.fields ?? []) as FieldError[];
    return Object.fromEntries(fields.map(({ field, message }) => [field, message]));
  }
}

type QueryValue = string | number | boolean | null | undefined;

export interface RequestOptions {
  query?: Record<string, QueryValue>;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const url = new URL(path, window.location.origin);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '')
      url.searchParams.set(key, String(value));
  }
  return url.toString();
}

async function toApiError(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as {
      error?: { code: string; message: string; details?: Record<string, unknown> };
      requestId?: string;
    };
    if (body.error) {
      const { code, message, details } = body.error;
      return new ApiError(response.status, code, message, details, body.requestId);
    }
  } catch {
    /* not JSON: fall through to a generic error */
  }
  return new ApiError(
    response.status,
    'SERVER_ERROR',
    'Something went wrong on our side. Please try again.',
  );
}

async function request<T>(
  method: string,
  path: string,
  body: unknown,
  { query, headers, signal }: RequestOptions = {},
): Promise<T> {
  const init: RequestInit = {
    method,
    signal,
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  };

  let response: Response;
  try {
    response = await fetch(buildUrl(path, query), init);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      "Can't reach the server. Check your connection and try again.",
    );
  }

  if (!response.ok) {
    // The session is over (expired, logged out elsewhere, or removed by an admin). A wrong
    // password at login is a 401 too, but there was no session to end.
    if (response.status === 401 && path !== '/api/auth/login') listeners.forEach((l) => l());
    throw await toApiError(response);
  }
  // 202 Accepted and 204 No Content may have no body.
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const api = {
  get: <T>(path: string, options?: RequestOptions) => request<T>('GET', path, undefined, options),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>('POST', path, body ?? {}, options),
  put: <T>(path: string, body: unknown, options?: RequestOptions) =>
    request<T>('PUT', path, body, options),
  patch: <T>(path: string, body: unknown, options?: RequestOptions) =>
    request<T>('PATCH', path, body, options),
  delete: <T = void>(path: string, options?: RequestOptions) =>
    request<T>('DELETE', path, undefined, options),
};
