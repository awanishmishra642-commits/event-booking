import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { server } from '../../../test/msw-server';
import { alice, apiError, meAs, noEvents } from '../../../test/fixtures';
import { renderApp } from '../../../test/render';

const invalidLink = () =>
  apiError(400, 'INVALID_TOKEN', 'This link is invalid or has expired. Ask for a new one.');

describe('forgotten password', () => {
  it('is linked from the login page and emails a reset link', async () => {
    let sent: unknown;
    server.use(
      http.post('/api/auth/forgot-password', async ({ request }) => {
        sent = await request.json();
        return new HttpResponse(null, { status: 202 });
      }),
    );
    const { user } = renderApp('/login');

    await user.click(await screen.findByRole('link', { name: 'Forgot password?' }));
    expect(await screen.findByRole('heading', { name: 'Reset your password' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Email me a link' }));
    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Email'), 'alice@example.com');
    await user.click(screen.getByRole('button', { name: 'Email me a link' }));

    expect(
      await screen.findByText(/If an account uses alice@example.com, we've emailed it a link/),
    ).toBeInTheDocument();
    expect(sent).toEqual({ email: 'alice@example.com' });
  });

  it('sets a new password from the emailed link', async () => {
    let sent: unknown;
    server.use(
      http.post('/api/auth/reset-password', async ({ request }) => {
        sent = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user } = renderApp('/reset-password?token=abc123');

    await user.type(await screen.findByLabelText('New password'), 'short');
    await user.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(await screen.findByText('Password must be at least 8 characters')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('New password'));
    await user.type(screen.getByLabelText('New password'), 'Brand-new-pass1');
    await user.click(screen.getByRole('button', { name: 'Save new password' }));

    expect(await screen.findByText(/Password changed/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    expect(sent).toEqual({ token: 'abc123', password: 'Brand-new-pass1' });
  });

  it('explains an expired link and offers a new one', async () => {
    server.use(http.post('/api/auth/reset-password', invalidLink));
    const { user } = renderApp('/reset-password?token=old');

    await user.type(await screen.findByLabelText('New password'), 'Brand-new-pass1');
    await user.click(screen.getByRole('button', { name: 'Save new password' }));

    expect(await screen.findByText(/invalid or has expired/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ask for a new link' })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
  });
});

describe('confirming an email address', () => {
  it('confirms from the emailed link and drops the reminder', async () => {
    let token: unknown;
    server.use(
      meAs({ ...alice, emailVerified: false }),
      noEvents,
      http.post('/api/auth/verify-email', async ({ request }) => {
        token = ((await request.json()) as { token: string }).token;
        return HttpResponse.json({ user: { ...alice, emailVerified: true } });
      }),
    );

    renderApp('/verify-email?token=t1', { token: 't' });

    expect(await screen.findByRole('heading', { name: 'Email confirmed' })).toBeInTheDocument();
    expect(token).toBe('t1');
    expect(screen.getByRole('link', { name: 'Find events' })).toHaveAttribute('href', '/');
    await waitFor(() => expect(screen.queryByText(/Confirm your email/)).not.toBeInTheDocument());
  });

  it('says when the link no longer works', async () => {
    server.use(http.post('/api/auth/verify-email', invalidLink));

    renderApp('/verify-email?token=used');

    expect(
      await screen.findByRole('heading', { name: "This link didn't work" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/invalid or has expired/)).toBeInTheDocument();
  });

  it('reminds an unconfirmed customer, and sends the link again on request', async () => {
    let resent = false;
    server.use(
      meAs({ ...alice, emailVerified: false }),
      noEvents,
      http.post('/api/auth/resend-verification', () => {
        resent = true;
        return new HttpResponse(null, { status: 202 });
      }),
    );
    const { user } = renderApp('/', { token: 't' });

    const banner = await screen.findByRole('status', { name: 'Confirm your email' });
    expect(banner).toHaveTextContent('We sent a link to alice@example.com');
    await user.click(screen.getByRole('button', { name: 'Send the link again' }));

    expect(await screen.findByText('Sent! Check your inbox.')).toBeInTheDocument();
    expect(resent).toBe(true);
  });

  it('does not nag a confirmed customer', async () => {
    server.use(meAs(alice), noEvents);

    renderApp('/', { token: 't' });

    expect(await screen.findByRole('button', { name: /account menu/i })).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Confirm your email' })).not.toBeInTheDocument();
  });
});
