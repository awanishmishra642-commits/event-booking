import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { server } from '../../../test/msw-server';
import { admin, alice, anEvent, apiError, meAs, noEvents, onePage } from '../../../test/fixtures';
import { renderApp } from '../../../test/render';
import type { SupportMessage, SupportRequest, TicketEvent, User } from '../../lib/types';

const gig = anEvent({ name: 'Big Gig', code: 'BIG-GIG' });
const derby = anEvent({ name: 'Derby Day', code: 'DERBY' });

const sam: User = {
  ...alice,
  id: '33333333-3333-4333-8333-333333333333',
  name: 'Sam Support',
  role: 'SUPPORT',
};

function aRequest(overrides: Partial<SupportRequest> = {}): SupportRequest {
  return {
    id: '44444444-4444-4444-8444-444444444444',
    userId: alice.id,
    kind: 'BULK_BOOKING',
    eventId: gig.id,
    tickets: 40,
    contactEmail: alice.email,
    message: 'Company outing',
    status: 'OPEN',
    handledById: null,
    bookingId: null,
    createdAt: '2030-01-02T10:00:00.000Z',
    updatedAt: '2030-01-02T10:00:00.000Z',
    event: { id: gig.id, code: gig.code, name: gig.name },
    user: { id: alice.id, name: alice.name, email: alice.email },
    messages: [],
    ...overrides,
  };
}

let seq = 0;
const aMessage = (body: string, fromStaff: boolean): SupportMessage => ({
  id: `m-${++seq}`,
  body,
  fromStaff,
  author: fromStaff ? { id: sam.id, name: sam.name } : { id: alice.id, name: alice.name },
  createdAt: '2030-01-02T11:00:00.000Z',
});

/** A tiny in-memory support API, so tests can play a whole conversation. */
function supportApi(initial: SupportRequest[] = []) {
  let rows = initial;
  const calls: { path: string; body: unknown }[] = [];
  const save = (next: SupportRequest) => {
    rows = rows.map((r) => (r.id === next.id ? next : r));
    return HttpResponse.json(next);
  };
  const find = (id: unknown) => rows.find((r) => r.id === id)!;
  return {
    calls,
    rows: () => rows,
    handlers: [
      http.get('/api/support/requests/mine', () => HttpResponse.json(onePage(rows))),
      http.get('/api/support/requests', ({ request }) => {
        const status = new URL(request.url).searchParams.get('status');
        return HttpResponse.json(onePage(rows.filter((r) => !status || r.status === status)));
      }),
      http.post('/api/support/requests', async ({ request }) => {
        const body = (await request.json()) as Partial<SupportRequest>;
        calls.push({ path: 'create', body });
        const created = aRequest({
          id: `55555555-5555-4555-8555-${String(++seq).padStart(12, '0')}`,
          ...body,
          event: body.eventId ? { id: gig.id, code: gig.code, name: gig.name } : null,
        });
        rows = [created, ...rows];
        return HttpResponse.json(created, { status: 201 });
      }),
      http.post('/api/support/requests/:id/messages', async ({ request, params }) => {
        const body = (await request.json()) as { body: string };
        calls.push({ path: 'messages', body });
        const current = find(params.id);
        const staff = current.userId !== alice.id || calls.some((c) => c.path === 'as-staff');
        return save({
          ...current,
          messages: [...current.messages, aMessage(body.body, staff)],
        });
      }),
      http.post('/api/support/requests/:id/resolve', ({ params }) => {
        calls.push({ path: 'resolve', body: null });
        return save({ ...find(params.id), status: 'RESOLVED' });
      }),
      http.post('/api/support/requests/:id/feedback', async ({ request, params }) => {
        const body = (await request.json()) as { resolved: boolean; message?: string };
        calls.push({ path: 'feedback', body });
        const current = find(params.id);
        return save({
          ...current,
          status: body.resolved ? 'CLOSED' : 'OPEN',
          messages: body.message
            ? [...current.messages, aMessage(body.message, false)]
            : current.messages,
        });
      }),
      http.post('/api/support/requests/:id/book', async ({ request, params }) => {
        const body = (await request.json()) as { tickets: number; email: string };
        calls.push({ path: 'book', body });
        const current = find(params.id);
        return save({
          ...current,
          bookingId: '66666666-6666-4666-8666-666666666666',
          messages: [
            ...current.messages,
            aMessage(`Booked ${body.tickets} tickets for Big Gig on ${body.email}.`, true),
          ],
        });
      }),
    ],
  };
}

const upcomingEvents = (events: TicketEvent[]) =>
  http.get('/api/events/search', () =>
    HttpResponse.json({
      data: events,
      meta: { page: 1, pageSize: 100, total: events.length, totalPages: 1 },
    }),
  );

describe('Contact support (customers)', () => {
  it('sends a group booking request for an account email and lists it', async () => {
    const api = supportApi();
    server.use(meAs(alice), upcomingEvents([gig, derby]), ...api.handlers);
    const { user } = renderApp('/support', { token: 't' });

    await screen.findByRole('heading', { name: 'Contact support' });
    expect(await screen.findByText('No requests yet.')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('What do you need?'), 'BULK_BOOKING');
    // Books on the customer's own account unless they say otherwise.
    expect(screen.getByLabelText('Account email')).toHaveValue(alice.email);
    await user.selectOptions(await screen.findByLabelText('Event'), 'Big Gig');
    await user.clear(screen.getByLabelText('Tickets'));
    await user.type(screen.getByLabelText('Tickets'), '40');
    await user.clear(screen.getByLabelText('Account email'));
    await user.type(screen.getByLabelText('Account email'), 'team@example.com');
    await user.type(screen.getByLabelText('Message'), 'Company outing');
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    await waitFor(() =>
      expect(api.calls[0]?.body).toEqual({
        kind: 'BULK_BOOKING',
        eventId: gig.id,
        tickets: 40,
        contactEmail: 'team@example.com',
        message: 'Company outing',
      }),
    );
    const row = within(await screen.findByRole('list', { name: 'Your requests' })).getAllByRole(
      'listitem',
    )[0]!;
    expect(within(row).getByText('Group booking · Big Gig · 40 tickets')).toBeInTheDocument();
    expect(within(row).getByText('For team@example.com')).toBeInTheDocument();
    expect(within(row).getByText('Open')).toBeInTheDocument();
  });

  it('starts a message from a ready-made template', async () => {
    const api = supportApi();
    server.use(meAs(alice), upcomingEvents([gig]), ...api.handlers);
    const { user } = renderApp('/support', { token: 't' });

    await user.click(await screen.findByRole('button', { name: 'Refund question' }));
    expect(screen.getByLabelText('What do you need?')).toHaveValue('GENERAL');
    expect((screen.getByLabelText('Message') as HTMLTextAreaElement).value).toContain(
      'question about a refund',
    );

    await user.click(screen.getByRole('button', { name: 'Group booking' }));
    expect(screen.getByLabelText('What do you need?')).toHaveValue('BULK_BOOKING');
    expect((screen.getByLabelText('Message') as HTMLTextAreaElement).value).toContain('group');
  });

  it('checks the form before sending', async () => {
    const api = supportApi();
    server.use(meAs(alice), upcomingEvents([gig]), ...api.handlers);
    const { user } = renderApp(`/support?event=${gig.id}`, { token: 't' });

    // Coming from the booking dialog: group booking and the event are already chosen.
    expect(await screen.findByLabelText('What do you need?')).toHaveValue('BULK_BOOKING');
    await waitFor(() => expect(screen.getByLabelText('Event')).toHaveValue(gig.id));
    await user.clear(screen.getByLabelText('Tickets'));
    await user.type(screen.getByLabelText('Tickets'), '5');
    await user.clear(screen.getByLabelText('Account email'));
    await user.type(screen.getByLabelText('Account email'), 'nope');
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    expect(await screen.findByText('Up to 10 tickets can be booked directly')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Tell us what you need')).toBeInTheDocument();
    expect(api.calls).toEqual([]);
  });

  it('sends a general question without an event, and shows server errors', async () => {
    server.use(
      meAs(alice),
      upcomingEvents([gig]),
      ...supportApi().handlers.slice(0, 1),
      http.post('/api/support/requests', () =>
        apiError(429, 'RATE_LIMITED', 'Too many requests, try again later'),
      ),
    );
    const { user } = renderApp('/support', { token: 't' });

    await user.selectOptions(await screen.findByLabelText('What do you need?'), 'GENERAL');
    expect(screen.queryByLabelText('Tickets')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Account email')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Message'), 'Is there parking?');
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    expect(await screen.findByText('Too many requests, try again later')).toBeInTheDocument();
  });

  it('chats with support on an open request', async () => {
    const api = supportApi([aRequest({ messages: [aMessage('Which seats?', true)] })]);
    server.use(meAs(alice), upcomingEvents([gig]), ...api.handlers);
    const { user } = renderApp('/support', { token: 't' });

    const row = within(await screen.findByRole('list', { name: 'Your requests' })).getAllByRole(
      'listitem',
    )[0]!;
    const thread = within(row).getByRole('list', { name: 'Conversation' });
    expect(within(thread).getByText('Which seats?')).toBeInTheDocument();
    expect(within(thread).getByText('Support')).toBeInTheDocument();

    await user.type(within(row).getByLabelText('Your message'), 'Front rows please');
    await user.click(within(row).getByRole('button', { name: 'Send' }));

    expect(await within(thread).findByText('Front rows please')).toBeInTheDocument();
    expect(within(row).getByLabelText('Your message')).toHaveValue('');
  });

  it('asks whether a resolved request solved the problem; yes closes it', async () => {
    const api = supportApi([aRequest({ kind: 'GENERAL', status: 'RESOLVED' })]);
    server.use(meAs(alice), upcomingEvents([gig]), ...api.handlers);
    const { user } = renderApp('/support', { token: 't' });

    const row = within(await screen.findByRole('list', { name: 'Your requests' })).getAllByRole(
      'listitem',
    )[0]!;
    expect(within(row).getByText('Did this solve your problem?')).toBeInTheDocument();
    expect(within(row).queryByLabelText('Your message')).not.toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: "Yes, it's solved" }));

    expect(await within(row).findByText('Closed')).toBeInTheDocument();
    expect(api.calls.at(-1)).toEqual({ path: 'feedback', body: { resolved: true } });
    expect(within(row).queryByText('Did this solve your problem?')).not.toBeInTheDocument();
  });

  it('reopens a resolved request with what is still wrong', async () => {
    const api = supportApi([aRequest({ kind: 'GENERAL', status: 'RESOLVED' })]);
    server.use(meAs(alice), upcomingEvents([gig]), ...api.handlers);
    const { user } = renderApp('/support', { token: 't' });

    const row = within(await screen.findByRole('list', { name: 'Your requests' })).getAllByRole(
      'listitem',
    )[0]!;
    await user.click(within(row).getByRole('button', { name: 'No, reopen it' }));
    await user.type(within(row).getByLabelText("What's still wrong?"), 'Still no refund');
    await user.click(within(row).getByRole('button', { name: 'Reopen request' }));

    expect(await within(row).findByText('Open')).toBeInTheDocument();
    expect(api.calls.at(-1)).toEqual({
      path: 'feedback',
      body: { resolved: false, message: 'Still no refund' },
    });
    expect(within(row).getByText('Still no refund')).toBeInTheDocument();
  });

  it('shows when support has booked a group request, with a link to the bookings', async () => {
    server.use(
      meAs(alice),
      upcomingEvents([gig]),
      ...supportApi([aRequest({ bookingId: '66666666-6666-4666-8666-666666666666' })]).handlers,
    );
    renderApp('/support', { token: 't' });

    const row = within(await screen.findByRole('list', { name: 'Your requests' })).getAllByRole(
      'listitem',
    )[0]!;
    expect(within(row).getByText(/Support booked these tickets/)).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'See My bookings' })).toHaveAttribute(
      'href',
      '/bookings',
    );
  });

  it('keeps customers out of the staff inbox', async () => {
    server.use(meAs(alice), noEvents);
    renderApp('/support/inbox', { token: 't' });

    expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Inbox' })).not.toBeInTheDocument();
  });
});

describe('Support inbox (staff)', () => {
  const openInbox = async (api: ReturnType<typeof supportApi>, as: User = sam) => {
    server.use(meAs(as), noEvents, ...api.handlers);
    const rendered = renderApp('/', { token: 't' });
    await rendered.user.click(await screen.findByRole('link', { name: 'Inbox' }));
    const row = within(await screen.findByRole('list', { name: 'Open requests' })).getAllByRole(
      'listitem',
    )[0]!;
    return { ...rendered, row };
  };

  it('replies without resolving, then resolves separately', async () => {
    const api = supportApi([aRequest({ kind: 'GENERAL', tickets: null, contactEmail: null })]);
    api.calls.push({ path: 'as-staff', body: null });
    const { user, row } = await openInbox(api);

    expect(within(row).getByText('Alice Rao')).toBeInTheDocument();
    expect(within(row).getByText('alice@example.com')).toBeInTheDocument();
    expect(within(row).getByText('Company outing')).toBeInTheDocument();

    await user.type(within(row).getByLabelText('Reply to Alice Rao'), 'Parking is at the back.');
    await user.click(within(row).getByRole('button', { name: 'Send reply' }));
    expect(await within(row).findByText('Parking is at the back.')).toBeInTheDocument();
    expect(api.calls.map((c) => c.path)).not.toContain('resolve');
    expect(within(row).getByText('Open')).toBeInTheDocument();

    await user.click(within(row).getByRole('button', { name: 'Mark as resolved' }));
    expect(
      await screen.findByText("Marked as resolved. We'll ask Alice Rao if it helped."),
    ).toBeInTheDocument();
    expect(await screen.findByText('No open requests. All caught up!')).toBeInTheDocument();
  });

  it('books from a panel prefilled with the tickets and account, which support can adjust', async () => {
    const api = supportApi([aRequest({ contactEmail: 'team@example.com' })]);
    const { user, row } = await openInbox(api);

    const panel = within(row).getByRole('form', { name: 'Book tickets' });
    expect(within(panel).getByLabelText('Tickets to book')).toHaveValue(40);
    expect(within(panel).getByLabelText('Book on account')).toHaveValue('team@example.com');
    await user.clear(within(panel).getByLabelText('Tickets to book'));
    await user.type(within(panel).getByLabelText('Tickets to book'), '42');
    await user.click(within(panel).getByRole('button', { name: 'Book tickets' }));

    expect(
      await within(row).findByText('Booked 42 tickets for Big Gig on team@example.com.'),
    ).toBeInTheDocument();
    expect(api.calls.at(-1)).toEqual({
      path: 'book',
      body: { tickets: 42, email: 'team@example.com' },
    });
    expect(within(row).queryByRole('form', { name: 'Book tickets' })).not.toBeInTheDocument();
    expect(within(row).getByText('Tickets booked')).toBeInTheDocument();
  });

  it("prefills the requester's own email when the request names no account", async () => {
    const { row } = await openInbox(supportApi([aRequest({ contactEmail: null })]));

    expect(
      within(within(row).getByRole('form', { name: 'Book tickets' })).getByLabelText(
        'Book on account',
      ),
    ).toHaveValue('alice@example.com');
  });

  it('checks the panel before booking, and shows why a booking failed', async () => {
    const api = supportApi([aRequest({ contactEmail: 'nobody@example.com' })]);
    server.use(
      http.post('/api/support/requests/:id/book', () =>
        apiError(404, 'NOT_FOUND', 'No account uses nobody@example.com.'),
      ),
    );
    const { user, row } = await openInbox({
      ...api,
      handlers: api.handlers.filter((_, i) => i !== 6),
    });
    const panel = within(row).getByRole('form', { name: 'Book tickets' });

    await user.clear(within(panel).getByLabelText('Tickets to book'));
    await user.click(within(panel).getByRole('button', { name: 'Book tickets' }));
    expect(await within(panel).findByText('Book at least 1 ticket')).toBeInTheDocument();

    await user.type(within(panel).getByLabelText('Tickets to book'), '40');
    await user.click(within(panel).getByRole('button', { name: 'Book tickets' }));
    expect(await within(row).findByText('No account uses nobody@example.com.')).toBeInTheDocument();
  });

  it('lists resolved and closed requests on their own tabs; admins use it too', async () => {
    const api = supportApi([
      aRequest({ id: '77777777-7777-4777-8777-000000000001', status: 'OPEN' }),
      aRequest({
        id: '77777777-7777-4777-8777-000000000002',
        status: 'CLOSED',
        message: 'Done one',
      }),
    ]);
    const { user } = await openInbox(api, admin);

    await user.click(screen.getByRole('tab', { name: 'Closed' }));
    const row = within(await screen.findByRole('list', { name: 'Closed requests' })).getAllByRole(
      'listitem',
    )[0]!;
    expect(within(row).getByText('Done one')).toBeInTheDocument();
    expect(within(row).queryByRole('button', { name: 'Send reply' })).not.toBeInTheDocument();
    expect(within(row).queryByRole('button', { name: 'Mark as resolved' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Resolved' }));
    expect(await screen.findByText('Nothing waiting on customers.')).toBeInTheDocument();
  });
});

describe('Booking more than the limit', () => {
  it('offers a group booking request when the 10-ticket limit is hit', async () => {
    server.use(
      meAs(alice),
      upcomingEvents([gig]),
      ...supportApi().handlers,
      http.post('/api/events/:id/book', () =>
        apiError(
          409,
          'TICKET_LIMIT_REACHED',
          'You can book up to 10 tickets per event. For more, ask our support team for a bulk booking.',
          { limit: 10, held: 0, requested: 12, remaining: 10 },
        ),
      ),
    );
    const { user } = renderApp('/', { token: 't' });

    await user.click(await screen.findByRole('button', { name: 'Book tickets for Big Gig' }));
    const dialog = await screen.findByRole('dialog');
    await user.clear(within(dialog).getByLabelText('Tickets'));
    await user.type(within(dialog).getByLabelText('Tickets'), '12');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm booking' }));

    await user.click(await within(dialog).findByRole('link', { name: 'Ask for a group booking' }));
    expect(await screen.findByRole('heading', { name: 'Contact support' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Event')).toHaveValue(gig.id));
  });
});

describe('support: long lists and live updates', () => {
  const page = (rows: SupportRequest[], n: number, totalPages: number) => ({
    data: rows,
    meta: { page: n, pageSize: 20, total: totalPages * 20, totalPages },
  });

  it('pages the inbox', async () => {
    const asked: (string | null)[] = [];
    server.use(
      meAs(sam),
      noEvents,
      http.get('/api/support/requests', ({ request }) => {
        const n = Number(new URL(request.url).searchParams.get('page') ?? '1');
        asked.push(new URL(request.url).searchParams.get('page'));
        return HttpResponse.json(
          page([aRequest({ message: n === 1 ? 'First page ask' : 'Second page ask' })], n, 2),
        );
      }),
    );
    const { user } = renderApp('/support/inbox', { token: 't' });

    expect(await screen.findByText('First page ask')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next page' }));

    expect(await screen.findByText('Second page ask')).toBeInTheDocument();
    expect(asked).toContain('2');
  });

  it("pages a customer's own requests", async () => {
    server.use(
      meAs(alice),
      noEvents,
      http.get('/api/events', () =>
        HttpResponse.json({ data: [], meta: { page: 1, pageSize: 100, total: 0, totalPages: 0 } }),
      ),
      http.get('/api/support/requests/mine', ({ request }) => {
        const n = Number(new URL(request.url).searchParams.get('page') ?? '1');
        return HttpResponse.json(page([aRequest({ message: `Ask on page ${n}` })], n, 3));
      }),
    );
    const { user } = renderApp('/support', { token: 't' });

    expect(await screen.findByText('Ask on page 1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('Ask on page 2')).toBeInTheDocument();
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument();
  });

  it('refreshes the inbox by itself, so new messages appear without reloading', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let message = 'Before';
      server.use(
        meAs(sam),
        noEvents,
        http.get('/api/support/requests', () =>
          HttpResponse.json(page([aRequest({ message })], 1, 1)),
        ),
      );
      renderApp('/support/inbox', { token: 't' });
      expect(await screen.findByText('Before')).toBeInTheDocument();

      message = 'After';
      await vi.advanceTimersByTimeAsync(15_000);

      expect(await screen.findByText('After')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("warns staff when the tickets would go to someone else's account", async () => {
    server.use(
      meAs(sam),
      noEvents,
      http.get('/api/support/requests', () =>
        HttpResponse.json(page([aRequest({ contactEmail: 'team@example.com' })], 1, 1)),
      ),
    );
    const { user } = renderApp('/support/inbox', { token: 't' });

    const panel = await screen.findByRole('form', { name: 'Book tickets' });
    expect(within(panel).getByText(/Not Alice Rao's own account/)).toBeInTheDocument();
    await user.clear(within(panel).getByLabelText('Book on account'));
    await user.type(within(panel).getByLabelText('Book on account'), 'alice@example.com');
    expect(within(panel).queryByText(/own account/)).not.toBeInTheDocument();
  });
});
