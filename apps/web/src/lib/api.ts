/**
 * Typed fetch wrapper for the Stubly API.
 * - attaches the bearer token, sends/receives JSON
 * - turns every failure into an ApiError the UI can show (field errors for forms)
 * - clears the session when the server rejects our token (401)
 */

const TOKEN_KEY = 'stubly.token';

type Listener = (token: string | null) => void;
const listeners = new Set<Listener>();

/**
 * The access token. Both kinds survive a page reload; a "remember me" token lives in
 * localStorage (survives closing the browser), a normal one in sessionStorage (does not).
 */
export const tokenStore = {
  get(): string | null {
    return sessionStorage.getItem(TOKEN_KEY) ?? localStorage.getItem(TOKEN_KEY);
  },
  set(token: string | null, { remember = true }: { remember?: boolean } = {}): void {
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_KEY);
    if (token) (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
    listeners.forEach((listener) => listener(token));
  },
  /** Returns an unsubscribe function. */
  subscribe(listener: Listener): () => void {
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
  const token = tokenStore.get();
  const init: RequestInit = {
    method,
    signal,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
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
    // Our token was refused: the session is over, so log out everywhere in the app.
    if (response.status === 401 && token) tokenStore.set(null);
    throw await toApiError(response);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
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
