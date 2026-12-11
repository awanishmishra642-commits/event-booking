import { QueryClient } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { AppProviders } from '../src/app/AppProviders';
import { routes } from '../src/app/routes';
import { tokenStore } from '../src/lib/api';

/**
 * Renders the whole app (real routes, providers and guards) at `path`, against MSW.
 * Pass `token` to start logged in (the app then restores the session via /api/auth/me).
 */
export function renderApp(path = '/', { token }: { token?: string } = {}) {
  if (token) tokenStore.set(token);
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
