import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '../../test/msw-server';
import { api, ApiError, tokenStore } from './api';

describe('api client', () => {
  beforeEach(() => tokenStore.set(null));

  it('returns parsed JSON', async () => {
    server.use(http.get('/api/ping', () => HttpResponse.json({ pong: true })));

    await expect(api.get('/api/ping')).resolves.toEqual({ pong: true });
  });

  it('sends the bearer token when logged in, and none when logged out', async () => {
    const seen: (string | null)[] = [];
    server.use(
      http.get('/api/ping', ({ request }) => {
        seen.push(request.headers.get('authorization'));
        return HttpResponse.json({});
      }),
    );

    await api.get('/api/ping');
    tokenStore.set('abc.def.ghi');
    await api.get('/api/ping');

    expect(seen).toEqual([null, 'Bearer abc.def.ghi']);
  });

  it('sends JSON bodies and extra headers', async () => {
    let received: { body: unknown; type: string | null; key: string | null } | undefined;
    server.use(
      http.post('/api/things', async ({ request }) => {
        received = {
          body: await request.json(),
          type: request.headers.get('content-type'),
          key: request.headers.get('idempotency-key'),
        };
        return HttpResponse.json({ ok: true }, { status: 201 });
      }),
    );

    await api.post('/api/things', { tickets: 2 }, { headers: { 'Idempotency-Key': 'k1' } });

    expect(received).toEqual({ body: { tickets: 2 }, type: 'application/json', key: 'k1' });
  });

  it('builds query strings, skipping empty values', async () => {
    let url = '';
    server.use(
      http.get('/api/events/search', ({ request }) => {
        url = request.url;
        return HttpResponse.json({});
      }),
    );

    await api.get('/api/events/search', {
      query: { q: 'rock night', venue: '', page: 2, to: undefined },
    });

    expect(new URL(url).search).toBe('?q=rock+night&page=2');
  });

  it('resolves 204 No Content to undefined', async () => {
    server.use(http.delete('/api/events/1', () => new HttpResponse(null, { status: 204 })));

    await expect(api.delete('/api/events/1')).resolves.toBeUndefined();
  });

  it('turns the API error shape into an ApiError with field errors', async () => {
    server.use(
      http.post('/api/auth/register', () =>
        HttpResponse.json(
          {
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Request validation failed',
              details: { fields: [{ field: 'email', message: 'Enter a valid email address' }] },
            },
            requestId: 'req-1',
          },
          { status: 400 },
        ),
      ),
    );

    const error = await api.post('/api/auth/register', {}).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      requestId: 'req-1',
    });
    expect((error as ApiError).fieldErrors).toEqual({ email: 'Enter a valid email address' });
  });

  it('handles error responses that are not JSON (e.g. a proxy error page)', async () => {
    server.use(
      http.get('/api/ping', () => new HttpResponse('<h1>Bad gateway</h1>', { status: 502 })),
    );

    await expect(api.get('/api/ping')).rejects.toMatchObject({
      status: 502,
      code: 'SERVER_ERROR',
      message: 'Something went wrong on our side. Please try again.',
    });
  });

  it('reports network failures as NETWORK_ERROR', async () => {
    server.use(http.get('/api/ping', () => HttpResponse.error()));

    await expect(api.get('/api/ping')).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
      message: "Can't reach the server. Check your connection and try again.",
    });
  });

  it('logs out when an authenticated request is rejected with 401', async () => {
    tokenStore.set('expired.token.value');
    const listener = vi.fn();
    const unsubscribe = tokenStore.subscribe(listener);
    server.use(
      http.get('/api/bookings/me', () =>
        HttpResponse.json(
          { error: { code: 'UNAUTHENTICATED', message: 'Invalid or expired token' } },
          { status: 401 },
        ),
      ),
    );

    await expect(api.get('/api/bookings/me')).rejects.toMatchObject({ status: 401 });

    expect(tokenStore.get()).toBeNull();
    expect(listener).toHaveBeenCalledWith(null);
    unsubscribe();
  });
});

describe('tokenStore', () => {
  it('persists the token across reloads via localStorage', () => {
    tokenStore.set('persisted');

    expect(localStorage.getItem('stubly.token')).toBe('persisted');
    tokenStore.set(null);
    expect(localStorage.getItem('stubly.token')).toBeNull();
  });

  it('keeps a session-only token in sessionStorage, so it ends when the browser closes', () => {
    tokenStore.set('session-token', { remember: false });

    expect(sessionStorage.getItem('stubly.token')).toBe('session-token');
    expect(localStorage.getItem('stubly.token')).toBeNull();
    expect(tokenStore.get()).toBe('session-token');

    tokenStore.set(null);
    expect(sessionStorage.getItem('stubly.token')).toBeNull();
  });

  it('a remembered login replaces a session one, and vice versa', () => {
    tokenStore.set('session-token', { remember: false });
    tokenStore.set('long-token', { remember: true });

    expect(sessionStorage.getItem('stubly.token')).toBeNull();
    expect(tokenStore.get()).toBe('long-token');
  });
});
