import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { server } from '../../../test/msw-server';
import { admin, alice, anEvent, apiError, meAs, noEvents } from '../../../test/fixtures';
import { renderApp } from '../../../test/render';
import type { SupportRequest, TicketEvent, User } from '../../lib/types';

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
    message: 'Company outing',
    status: 'OPEN',
    response: null,
    handledById: null,
    createdAt: '2030-01-02T10:00:00.000Z',
    updatedAt: '2030-01-02T10:00:00.000Z',
    event: { id: gig.id, code: gig.code, name: gig.name },
    user: { id: alice.id, name: alice.name, email: alice.email },
    ...overrides,
  };
}

const upcomingEvents = (events: TicketEvent[]) =>
  http.get('/api/events/search', () =>
    HttpResponse.json({
      data: events,
      meta: { page: 1, pageSize: 100, total: events.length, totalPages: 1 },
    }),
  );

const myRequests = (rows: SupportRequest[]) =>
  http.get('/api/support/requests/mine', () => HttpResponse.json({ data: rows }));

describe('Contact support (customers)', () => {
  it('sends a group booking request and lists it under my requests', async () => {
    let rows: SupportRequest[] = [];
    let sent: unknown;
    server.use(
      meAs(alice),
      upcomingEvents([gig, derby]),
      http.get('/api/support/requests/mine', () => HttpResponse.json({ data: rows })),
      http.post('/api/support/requests', async ({ request }) => {
        sent = await request.json();
        const created = aRequest();
        rows = [created];
        return HttpResponse.json(created, { status: 201 });
      }),
    );
    const { user } = renderApp('/support', { token: 't' });

    await screen.findByRole('heading', { name: 'Contact support' });
    expect(await screen.findByText('No requests yet.')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('What do you need?'), 'BULK_BOOKING');
    await user.selectOptions(await screen.findByLabelText('Event'), 'Big Gig');
    await user.clear(screen.getByLabelText('Tickets'));
    await user.type(screen.getByLabelText('Tickets'), '40');
    await user.type(screen.getByLabelText('Message'), 'Company outing');
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    await waitFor(() =>
      expect(sent).toEqual({
        kind: 'BULK_BOOKING',
        eventId: gig.id,
        tickets: 40,
        message: 'Company outing',
      }),
    );
    const list = await screen.findByRole('list', { name: 'Your requests' });
    const row = within(list).getByRole('listitem');
    expect(within(row).getByText('Group booking · Big Gig · 40 tickets')).toBeInTheDocument();
    expect(within(row).getByText('Open')).toBeInTheDocument();
  });

  it('checks the form before sending: more than 10 tickets and a message', async () => {
    let posts = 0;
    server.use(
      meAs(alice),
      upcomingEvents([gig]),
      myRequests([]),
      http.post('/api/support/requests', () => {
        posts += 1;
        return HttpResponse.json(aRequest(), { status: 201 });
      }),
    );
    const { user } = renderApp(`/support?event=${gig.id}`, { token: 't' });

    // Coming from the booking dialog: group booking and the event are already chosen.
    expect(await screen.findByLabelText('What do you need?')).toHaveValue('BULK_BOOKING');
    await waitFor(() => expect(screen.getByLabelText('Event')).toHaveValue(gig.id));
    await user.clear(screen.getByLabelText('Tickets'));
    await user.type(screen.getByLabelText('Tickets'), '5');
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    expect(await screen.findByText('Up to 10 tickets can be booked directly')).toBeInTheDocument();
    expect(screen.getByText('Tell us what you need')).toBeInTheDocument();
    expect(posts).toBe(0);
  });

  it('sends a general question without an event, and shows server errors', async () => {
    let sent: unknown;
    server.use(
      meAs(alice),
      upcomingEvents([gig]),
      myRequests([]),
      http.post('/api/support/requests', async ({ request }) => {
        sent = await request.json();
        return apiError(429, 'RATE_LIMITED', 'Too many requests, try again later');
      }),
    );
    const { user } = renderApp('/support', { token: 't' });

    await user.selectOptions(await screen.findByLabelText('What do you need?'), 'GENERAL');
    expect(screen.queryByLabelText('Tickets')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Message'), 'Is there parking?');
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    expect(await screen.findByText('Too many requests, try again later')).toBeInTheDocument();
    expect(sent).toEqual({ kind: 'GENERAL', message: 'Is there parking?' });
  });

  it("shows support's reply on a resolved request", async () => {
    server.use(
      meAs(alice),
      upcomingEvents([gig]),
      myRequests([aRequest({ status: 'RESOLVED', response: 'Booked 40 seats for you.' })]),
    );
    renderApp('/support', { token: 't' });

    const row = within(await screen.findByRole('list', { name: 'Your requests' })).getByRole(
      'listitem',
    );
    expect(within(row).getByText('Resolved')).toBeInTheDocument();
    expect(within(row).getByText('Booked 40 seats for you.')).toBeInTheDocument();
  });

  it('keeps customers out of the staff inbox', async () => {
    server.use(meAs(alice), noEvents);
    renderApp('/support/inbox', { token: 't' });

    expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Inbox' })).not.toBeInTheDocument();
  });
});

describe('Support inbox (staff)', () => {
  it('lets support staff reply to and resolve an open request', async () => {
    let open = [aRequest()];
    let patched: unknown;
    let patchedId: string | undefined;
    server.use(
      meAs(sam),
      noEvents,
      http.get('/api/support/requests', ({ request }) => {
        const status = new URL(request.url).searchParams.get('status');
        return HttpResponse.json({ data: status === 'OPEN' ? open : [] });
      }),
      http.patch('/api/support/requests/:id', async ({ request, params }) => {
        patchedId = params.id as string;
        patched = await request.json();
        open = [];
        return HttpResponse.json({ ...aRequest(), status: 'RESOLVED' });
      }),
    );
    const { user } = renderApp('/', { token: 't' });

    await user.click(await screen.findByRole('link', { name: 'Inbox' }));
    const list = await screen.findByRole('list', { name: 'Open requests' });
    const row = within(list).getByRole('listitem');
    expect(within(row).getByText('Alice Rao')).toBeInTheDocument();
    expect(within(row).getByText('alice@example.com')).toBeInTheDocument();
    expect(within(row).getByText('Group booking · Big Gig · 40 tickets')).toBeInTheDocument();
    expect(within(row).getByText('Company outing')).toBeInTheDocument();

    await user.type(within(row).getByLabelText('Reply to Alice Rao'), 'Booked 40 seats.');
    await user.click(within(row).getByRole('button', { name: 'Reply and resolve' }));

    await waitFor(() =>
      expect(patched).toEqual({ status: 'RESOLVED', response: 'Booked 40 seats.' }),
    );
    expect(patchedId).toBe(aRequest().id);
    expect(
      await screen.findByText('Request resolved. Alice Rao can see your reply.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('No open requests. All caught up!')).toBeInTheDocument();
  });

  it('shows resolved requests on their own tab, and admins can use the inbox too', async () => {
    server.use(
      meAs(admin),
      noEvents,
      http.get('/api/support/requests', ({ request }) => {
        const status = new URL(request.url).searchParams.get('status');
        return HttpResponse.json({
          data:
            status === 'RESOLVED'
              ? [aRequest({ status: 'RESOLVED', response: 'All sorted.' })]
              : [],
        });
      }),
    );
    const { user } = renderApp('/support/inbox', { token: 't' });

    await user.click(await screen.findByRole('tab', { name: 'Resolved' }));
    const row = within(await screen.findByRole('list', { name: 'Resolved requests' })).getByRole(
      'listitem',
    );
    expect(within(row).getByText('All sorted.')).toBeInTheDocument();
    expect(
      within(row).queryByRole('button', { name: 'Reply and resolve' }),
    ).not.toBeInTheDocument();
  });
});

describe('Booking more than the limit', () => {
  it('offers a group booking request when the 10-ticket limit is hit', async () => {
    server.use(
      meAs(alice),
      upcomingEvents([gig]),
      myRequests([]),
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
