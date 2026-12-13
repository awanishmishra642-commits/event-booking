import { QueryClient } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { AppProviders } from '../src/app/AppProviders';
import { routes } from '../src/app/routes';
import { http, HttpResponse } from 'msw';
import { server } from './msw-server';

/**
 * Renders the whole app (real routes, providers and guards) at `path`, against MSW.
 * Pass `token` to start logged in: the test then answers /api/auth/me (e.g. with meAs).
 * Without it, /api/auth/me says 401, as for a visitor with no session cookie.
 */
export function renderApp(path = '/', { token }: { token?: string } = {}) {
  if (!token) {
    server.use(
      http.get('/api/auth/me', () =>
        HttpResponse.json(
          { error: { code: 'UNAUTHENTICATED', message: 'Please log in' } },
          { status: 401 },
        ),
      ),
    );
  }
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const user = userEvent.setup();
  render(
    <AppProviders queryClient={queryClient}>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return { router, user, queryClient };
}
