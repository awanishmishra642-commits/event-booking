import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { server } from '../../test/msw-server';
import { api, ApiError, session } from './api';

describe('api client', () => {
  it('returns parsed JSON', async () => {
    server.use(http.get('/api/ping', () => HttpResponse.json({ pong: true })));

    await expect(api.get('/api/ping')).resolves.toEqual({ pong: true });
  });

  it('sends no token: the HttpOnly session cookie goes with same-origin requests', async () => {
    const seen: (string | null)[] = [];
    server.use(
      http.get('/api/ping', ({ request }) => {
        seen.push(request.headers.get('authorization'));
        return HttpResponse.json({});
      }),
    );

    await api.get('/api/ping');

    expect(seen).toEqual([null]);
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

  it('resolves an empty 204 or 202 to undefined', async () => {
    server.use(
      http.delete('/api/events/1', () => new HttpResponse(null, { status: 204 })),
      http.post('/api/auth/forgot-password', () => new HttpResponse(null, { status: 202 })),
    );

    await expect(api.delete('/api/events/1')).resolves.toBeUndefined();
    await expect(api.post('/api/auth/forgot-password', {})).resolves.toBeUndefined();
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

  it('tells the app the session ended when a request is rejected with 401', async () => {
    const listener = vi.fn();
    const unsubscribe = session.onEnded(listener);
    server.use(
      http.get('/api/bookings/me', () =>
        HttpResponse.json(
          { error: { code: 'UNAUTHENTICATED', message: 'Invalid or expired session' } },
          { status: 401 },
        ),
      ),
      http.post('/api/auth/login', () =>
        HttpResponse.json(
          { error: { code: 'UNAUTHENTICATED', message: 'Invalid email or password' } },
          { status: 401 },
        ),
      ),
    );

    await expect(api.get('/api/bookings/me')).rejects.toMatchObject({ status: 401 });
    expect(listener).toHaveBeenCalledTimes(1);
    // A wrong password is not the end of a session.
    await expect(api.post('/api/auth/login', {})).rejects.toMatchObject({ status: 401 });
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });
});
