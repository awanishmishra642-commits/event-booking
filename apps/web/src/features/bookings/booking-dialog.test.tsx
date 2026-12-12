import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { server } from '../../../test/msw-server';
import { aBooking, alice, anEvent, apiError, eventSearch, meAs } from '../../../test/fixtures';
import { renderApp } from '../../../test/render';

const jazz = anEvent({
  name: 'Midnight Jazz',
  venue: 'Blue Room',
  price: 49.5,
  seatsAvailable: 20,
});

async function openDialog(event = jazz) {
  const app = renderApp('/', { token: 't' });
  await app.user.click(
    await screen.findByRole('button', { name: `Book tickets for ${event.name}` }),
  );
  return { ...app, dialog: screen.getByRole('dialog', { name: `Book ${event.name}` }) };
}

describe('booking dialog', () => {
  it('books the chosen number of tickets and confirms it', async () => {
    const requests: { body: unknown; key: string | null }[] = [];
    let seats = 20;
    server.use(
      meAs(alice),
      http.get('/api/events/search', () =>
        HttpResponse.json({
          data: [{ ...jazz, seatsAvailable: seats }],
          meta: { page: 1, pageSize: 12, total: 1, totalPages: 1 },
        }),
      ),
      http.post(`/api/events/${jazz.id}/book`, async ({ request }) => {
        requests.push({ body: await request.json(), key: request.headers.get('idempotency-key') });
        seats -= 2;
        return HttpResponse.json(
          aBooking({ eventId: jazz.id, tickets: 2, unitPrice: 49.5, totalPrice: 99 }),
          { status: 201 },
        );
      }),
    );
    const { user, dialog } = await openDialog();

    expect(within(dialog).getByText('Blue Room', { exact: false })).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Tickets')).toHaveValue(1);
    await user.click(within(dialog).getByRole('button', { name: 'Add a ticket' }));
    expect(within(dialog).getByText('₹99.00')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Confirm booking' }));

    expect(
      await within(dialog).findByRole('heading', { name: "You're going!" }),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('2 tickets · ₹99.00')).toBeInTheDocument();
    expect(requests).toEqual([
      { body: { tickets: 2 }, key: expect.stringMatching(/^[\w-]{8,100}$/) },
    ]);
    // The dashboard refreshes so the card shows the new seat count.
    expect(await screen.findByText('18 seats left')).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'View my bookings' })).toHaveAttribute(
      'href',
      '/bookings',
    );
  });

  it('never offers more tickets than there are seats', async () => {
    const few = anEvent({ name: 'Tiny Gig', seatsAvailable: 3 });
    server.use(meAs(alice), eventSearch([few]).handler);
    const { user, dialog } = await openDialog(few);

    const input = within(dialog).getByLabelText('Tickets');
    await user.clear(input);
    await user.type(input, '4');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm booking' }));

    expect(await within(dialog).findByText('Only 3 seats available')).toBeInTheDocument();
    await user.clear(input);
    await user.type(input, '3');
    expect(within(dialog).getByRole('button', { name: 'Add a ticket' })).toBeDisabled();
  });

  it('rejects zero and fractional ticket counts before calling the API', async () => {
    server.use(meAs(alice), eventSearch([jazz]).handler);
    const { user, dialog } = await openDialog();

    const input = within(dialog).getByLabelText('Tickets');
    await user.clear(input);
    await user.type(input, '0');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm booking' }));
    expect(await within(dialog).findByText('Book at least 1 ticket')).toBeInTheDocument();

    await user.clear(input);
    await user.type(input, '1.5');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm booking' }));
    expect(await within(dialog).findByText('Tickets must be a whole number')).toBeInTheDocument();
  });

  it('explains when someone else took the seats first, and refreshes availability', async () => {
    const search = eventSearch([jazz]);
    server.use(
      meAs(alice),
      search.handler,
      http.post(`/api/events/${jazz.id}/book`, () =>
        apiError(409, 'INSUFFICIENT_SEATS', 'Only 1 seat left', { available: 1, requested: 2 }),
      ),
    );
    const { user, dialog } = await openDialog();
    const loadsBefore = search.queries.length;

    await user.click(within(dialog).getByRole('button', { name: 'Add a ticket' }));
    await user.click(within(dialog).getByRole('button', { name: 'Confirm booking' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Only 1 seat left');
    await waitFor(() => expect(search.queries.length).toBeGreaterThan(loadsBefore));
  });

  it('reuses the same Idempotency-Key when retrying after a network failure', async () => {
    const keys: (string | null)[] = [];
    server.use(
      meAs(alice),
      eventSearch([jazz]).handler,
      http.post(`/api/events/${jazz.id}/book`, ({ request }) => {
        keys.push(request.headers.get('idempotency-key'));
        return keys.length === 1
          ? HttpResponse.error()
          : HttpResponse.json(aBooking({ eventId: jazz.id }), { status: 201 });
      }),
    );
    const { user, dialog } = await openDialog();

    await user.click(within(dialog).getByRole('button', { name: 'Confirm booking' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent("Can't reach the server");
    await user.click(within(dialog).getByRole('button', { name: 'Confirm booking' }));

    expect(
      await within(dialog).findByRole('heading', { name: "You're going!" }),
    ).toBeInTheDocument();
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it('closes on Escape and returns focus to the Book button', async () => {
    server.use(meAs(alice), eventSearch([jazz]).handler);
    const { user } = await openDialog();

    expect(screen.getByLabelText('Tickets')).toHaveFocus();
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Book tickets for Midnight Jazz' })).toHaveFocus();
  });
});
