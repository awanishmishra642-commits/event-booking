import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { server } from '../../../test/msw-server';
import { admin, alice, apiError, meAs, noEvents, onePage } from '../../../test/fixtures';
import { renderApp } from '../../../test/render';

/** The session lives only in the HttpOnly cookie: nothing a script could steal. */
const expectNothingStored = () => {
  expect(Object.keys(localStorage).filter((k) => k.includes('token'))).toEqual([]);
  expect(Object.keys(sessionStorage)).toEqual([]);
};

describe('authentication', () => {
  describe('route protection', () => {
    it('sends logged-out visitors to the login page', async () => {
      const { router } = renderApp('/bookings');

      expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/login');
    });

    it('restores a saved session on reload and shows who is logged in', async () => {
      server.use(meAs(alice), noEvents);

      renderApp('/', { token: 'saved-token' });

      expect(
        await screen.findByRole('button', { name: /account menu for alice rao/i }),
      ).toBeInTheDocument();
    });

    it('drops a saved session the server no longer accepts', async () => {
      server.use(
        http.get('/api/auth/me', () =>
          apiError(401, 'UNAUTHENTICATED', 'Invalid or expired token'),
        ),
      );

      renderApp('/bookings', { token: 'expired-token' });

      expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    });

    it('keeps regular users out of admin pages', async () => {
      server.use(meAs(alice), noEvents);

      const { router } = renderApp('/admin', { token: 't' });

      await waitFor(() => expect(router.state.location.pathname).toBe('/'));
      expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
    });

    it('lets admins in and shows them the Admin link', async () => {
      server.use(
        meAs(admin),
        http.get('/api/events', () =>
          HttpResponse.json({ data: [], meta: { page: 1, pageSize: 50, total: 0, totalPages: 0 } }),
        ),
      );

      renderApp('/admin', { token: 't' });

      expect(await screen.findByRole('heading', { name: 'Manage events' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument();
    });

    it('sends logged-in users away from the login page', async () => {
      server.use(meAs(alice), noEvents);

      const { router } = renderApp('/login', { token: 't' });

      await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    });
  });

  describe('login', () => {
    it('logs in and returns to the page the user originally asked for', async () => {
      server.use(
        http.post('/api/auth/login', () => HttpResponse.json({ user: alice, token: 'new-token' })),
        http.get('/api/bookings/me', () => HttpResponse.json(onePage([]))),
      );
      const { user, router } = renderApp('/bookings');

      await user.type(await screen.findByLabelText('Email'), 'alice@example.com');
      await user.type(screen.getByLabelText('Password'), 'Sup3r-secret');
      await user.click(screen.getByRole('button', { name: 'Log in' }));

      await waitFor(() => expect(router.state.location.pathname).toBe('/bookings'));
      expectNothingStored();
    });

    it('remembers the login across browser restarts only when "Remember me" is ticked', async () => {
      const bodies: unknown[] = [];
      server.use(
        http.post('/api/auth/login', async ({ request }) => {
          bodies.push(await request.json());
          return HttpResponse.json({ user: alice, token: `token-${bodies.length}` });
        }),
        noEvents,
      );
      const { user } = renderApp('/login');

      await user.type(await screen.findByLabelText('Email'), 'alice@example.com');
      await user.type(screen.getByLabelText('Password'), 'Sup3r-secret');
      const remember = screen.getByRole('checkbox', { name: 'Remember me' });
      expect(remember).not.toBeChecked();
      await user.click(remember);
      await user.click(screen.getByRole('button', { name: 'Log in' }));

      await waitFor(() => expect(bodies).toHaveLength(1));
      expect(bodies[0]).toEqual({
        email: 'alice@example.com',
        password: 'Sup3r-secret',
        rememberMe: true,
      });
    });

    it('keeps a normal login for this browser session only', async () => {
      let body: unknown;
      server.use(
        http.post('/api/auth/login', async ({ request }) => {
          body = await request.json();
          return HttpResponse.json({ user: alice, token: 'session-token' });
        }),
        noEvents,
      );
      const { user } = renderApp('/login');

      await user.type(await screen.findByLabelText('Email'), 'alice@example.com');
      await user.type(screen.getByLabelText('Password'), 'Sup3r-secret');
      await user.click(screen.getByRole('button', { name: 'Log in' }));

      await waitFor(() => expect(body).toMatchObject({ rememberMe: false }));
    });

    it('shows the server message for wrong credentials', async () => {
      server.use(
        http.post('/api/auth/login', () =>
          apiError(401, 'UNAUTHENTICATED', 'Invalid email or password'),
        ),
      );
      const { user } = renderApp('/login');

      await user.type(await screen.findByLabelText('Email'), 'alice@example.com');
      await user.type(screen.getByLabelText('Password'), 'wrong-password');
      await user.click(screen.getByRole('button', { name: 'Log in' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    });

    it('validates in the browser before calling the API', async () => {
      const { user } = renderApp('/login');

      await user.click(await screen.findByRole('button', { name: 'Log in' }));

      expect(await screen.findByText('Email is required')).toBeInTheDocument();
      expect(screen.getByText('Password is required')).toBeInTheDocument();
      expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    });
  });

  describe('register', () => {
    it('creates the account, logs in and lands on the events page', async () => {
      let sent: unknown;
      server.use(
        http.post('/api/auth/register', async ({ request }) => {
          sent = await request.json();
          return HttpResponse.json({ user: alice, token: 'fresh-token' }, { status: 201 });
        }),
        noEvents,
      );
      const { user, router } = renderApp('/register');

      await user.type(await screen.findByLabelText('Name'), 'Alice Rao');
      await user.type(screen.getByLabelText('Email'), 'alice@example.com');
      await user.type(screen.getByLabelText('Password'), 'Sup3r-secret');
      await user.click(screen.getByRole('button', { name: 'Create account' }));

      await waitFor(() => expect(router.state.location.pathname).toBe('/'));
      expect(sent).toEqual({
        name: 'Alice Rao',
        email: 'alice@example.com',
        password: 'Sup3r-secret',
      });
      expectNothingStored();
    });

    it('shows a taken email next to the email field', async () => {
      server.use(
        http.post('/api/auth/register', () =>
          apiError(409, 'EMAIL_TAKEN', 'Email is already registered'),
        ),
      );
      const { user } = renderApp('/register');

      await user.type(await screen.findByLabelText('Name'), 'Alice');
      await user.type(screen.getByLabelText('Email'), 'alice@example.com');
      await user.type(screen.getByLabelText('Password'), 'Sup3r-secret');
      await user.click(screen.getByRole('button', { name: 'Create account' }));

      const email = screen.getByLabelText('Email');
      await waitFor(() => expect(email).toHaveAttribute('aria-invalid', 'true'));
      expect(email).toHaveAccessibleDescription('Email is already registered');
    });

    it('enforces the password length rules from the API', async () => {
      const { user } = renderApp('/register');

      await user.type(await screen.findByLabelText('Password'), 'short');
      await user.click(screen.getByRole('button', { name: 'Create account' }));

      expect(await screen.findByText('Password must be at least 8 characters')).toBeInTheDocument();
    });
  });

  it('logs out from the account menu, ending the session on the server', async () => {
    let loggedOut = false;
    server.use(
      meAs(alice),
      noEvents,
      http.post('/api/auth/logout', () => {
        loggedOut = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user, router } = renderApp('/bookings', { token: 't' });
    server.use(http.get('/api/bookings/me', () => HttpResponse.json(onePage([]))));

    await user.click(await screen.findByRole('button', { name: /account menu/i }));
    await user.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Log out' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(loggedOut).toBe(true);
  });

  it('never sends a token header: the browser sends the HttpOnly cookie itself', async () => {
    const headers: (string | null)[] = [];
    server.use(
      http.get('/api/auth/me', ({ request }) => {
        headers.push(request.headers.get('authorization'));
        return HttpResponse.json({ user: alice });
      }),
      noEvents,
    );

    renderApp('/', { token: 't' });

    expect(await screen.findByRole('button', { name: /account menu/i })).toBeInTheDocument();
    expect(headers).toEqual([null]);
  });
});
