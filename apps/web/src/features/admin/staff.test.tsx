import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { server } from '../../../test/msw-server';
import { admin, alice, apiError, meAs, noEvents } from '../../../test/fixtures';
import { renderApp } from '../../../test/render';
import type { User } from '../../lib/types';

const sam: User = {
  ...alice,
  id: '33333333-3333-4333-8333-333333333333',
  name: 'Sam Support',
  email: 'sam@example.com',
  role: 'SUPPORT',
};

/** GET /api/admin/staff backed by a mutable list, so tests can see it refresh. */
function staffList(initial: User[]) {
  let rows = initial;
  return {
    handler: http.get('/api/admin/staff', () => HttpResponse.json({ data: rows })),
    set: (next: User[]) => (rows = next),
  };
}

const emptyAdminEvents = http.get('/api/events', () =>
  HttpResponse.json({ data: [], meta: { page: 1, pageSize: 50, total: 0, totalPages: 0 } }),
);

describe('admin: support staff', () => {
  it('is reachable from the admin events page and lists the team with roles', async () => {
    server.use(meAs(admin), emptyAdminEvents, staffList([admin, sam]).handler);
    const { user } = renderApp('/admin', { token: 't' });

    await user.click(await screen.findByRole('link', { name: 'Support staff' }));

    expect(await screen.findByRole('heading', { name: 'Support staff' })).toBeInTheDocument();
    const rows = within(await screen.findByRole('list', { name: 'Team' })).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(within(rows[1]!).getByText('Sam Support')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('sam@example.com')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('Support')).toBeInTheDocument();
    expect(within(rows[0]!).getByText('Admin')).toBeInTheDocument();
  });

  it('adds a support agent and shows them in the list', async () => {
    const list = staffList([admin]);
    let sent: unknown;
    server.use(
      meAs(admin),
      list.handler,
      http.post('/api/admin/staff', async ({ request }) => {
        sent = await request.json();
        list.set([admin, sam]);
        return HttpResponse.json(sam, { status: 201 });
      }),
    );
    const { user } = renderApp('/admin/staff', { token: 't' });

    const form = await screen.findByRole('form', { name: 'Add a support agent' });
    await user.type(within(form).getByLabelText('Name'), 'Sam Support');
    await user.type(within(form).getByLabelText('Email'), 'sam@example.com');
    await user.type(within(form).getByLabelText('Temporary password'), 'Passw0rd-123');
    await user.click(within(form).getByRole('button', { name: 'Add agent' }));

    await waitFor(() =>
      expect(sent).toEqual({
        name: 'Sam Support',
        email: 'sam@example.com',
        password: 'Passw0rd-123',
      }),
    );
    expect(
      await screen.findByText('Sam Support can now log in and answer support requests.'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('list', { name: 'Team' })).getAllByRole('listitem'),
    ).toHaveLength(2);
    expect(within(form).getByLabelText('Name')).toHaveValue('');
  });

  it('checks the form first, and shows a taken email on its field', async () => {
    let posts = 0;
    server.use(
      meAs(admin),
      staffList([admin]).handler,
      http.post('/api/admin/staff', () => {
        posts += 1;
        return apiError(409, 'EMAIL_TAKEN', 'Email is already registered');
      }),
    );
    const { user } = renderApp('/admin/staff', { token: 't' });

    const form = await screen.findByRole('form', { name: 'Add a support agent' });
    await user.click(within(form).getByRole('button', { name: 'Add agent' }));
    expect(await within(form).findByText('Name is required')).toBeInTheDocument();
    expect(within(form).getByText('Password must be at least 8 characters')).toBeInTheDocument();
    expect(posts).toBe(0);

    await user.type(within(form).getByLabelText('Name'), 'Sam');
    await user.type(within(form).getByLabelText('Email'), 'alice@example.com');
    await user.type(within(form).getByLabelText('Temporary password'), 'Passw0rd-123');
    await user.click(within(form).getByRole('button', { name: 'Add agent' }));

    expect(await within(form).findByText('Email is already registered')).toBeInTheDocument();
    expect(within(form).getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
  });

  it('is for admins only: support agents are sent back to events', async () => {
    server.use(meAs(sam), noEvents);
    renderApp('/admin/staff', { token: 't' });

    expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
  });

  it('removes a support agent after confirming, and never offers it for admins', async () => {
    const list = staffList([admin, sam]);
    let removed: string | undefined;
    server.use(
      meAs(admin),
      list.handler,
      http.delete('/api/admin/staff/:id', ({ params }) => {
        removed = String(params.id);
        list.set([admin]);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user } = renderApp('/admin/staff', { token: 't' });

    const rows = within(await screen.findByRole('list', { name: 'Team' })).getAllByRole('listitem');
    expect(within(rows[0]!).queryByRole('button', { name: /Remove/ })).not.toBeInTheDocument();
    await user.click(within(rows[1]!).getByRole('button', { name: 'Remove Sam Support' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Remove Sam Support?' });
    expect(dialog).toHaveTextContent(/logged out everywhere/);
    await user.click(within(dialog).getByRole('button', { name: 'Remove agent' }));

    expect(
      await screen.findByText('Sam Support is no longer on the support team.'),
    ).toBeInTheDocument();
    expect(removed).toBe(sam.id);
    await waitFor(() =>
      expect(
        within(screen.getByRole('list', { name: 'Team' })).getAllByRole('listitem'),
      ).toHaveLength(1),
    );
  });
});
