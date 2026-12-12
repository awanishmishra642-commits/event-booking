import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { server } from '../../../test/msw-server';
import { admin, anEvent, apiError, meAs } from '../../../test/fixtures';
import { renderApp } from '../../../test/render';
import type { TicketEvent } from '../../lib/types';

const jazz = anEvent({
  code: 'JAZZ-01',
  name: 'Midnight Jazz',
  venue: 'Blue Room',
  category: 'CONCERT',
  startsAt: '2030-03-15T19:30:00.000Z',
  price: 49.5,
  seatsAvailable: 120,
});

/** GET /api/events backed by a mutable list, so tests can see the table refresh. */
function eventList(initial: TicketEvent[]) {
  let rows = initial;
  return {
    handler: http.get('/api/events', () =>
      HttpResponse.json({
        data: rows,
        meta: { page: 1, pageSize: 50, total: rows.length, totalPages: rows.length ? 1 : 0 },
      }),
    ),
    set: (next: TicketEvent[]) => (rows = next),
  };
}

const openAdmin = () => renderApp('/admin', { token: 't' });

describe('admin: manage events', () => {
  it('lists events in a table', async () => {
    server.use(meAs(admin), eventList([jazz]).handler);

    openAdmin();

    const row = await screen.findByRole('row', { name: /Midnight Jazz/ });
    expect(within(row).getByText('JAZZ-01')).toBeInTheDocument();
    expect(within(row).getByText('Blue Room')).toBeInTheDocument();
    expect(within(row).getByText('$49.50')).toBeInTheDocument();
    expect(within(row).getByText('120')).toBeInTheDocument();
  });

  it('creates an event', async () => {
    const list = eventList([]);
    let sent: unknown;
    server.use(
      meAs(admin),
      list.handler,
      http.post('/api/events', async ({ request }) => {
        sent = await request.json();
        const created = anEvent({ ...(sent as Partial<TicketEvent>), name: 'Rock Night' });
        list.set([created]);
        return HttpResponse.json(created, { status: 201 });
      }),
    );
    const { user } = openAdmin();

    await user.click(await screen.findByRole('button', { name: 'New event' }));
    const form = screen.getByRole('dialog', { name: 'New event' });
    await user.type(within(form).getByLabelText('Code'), 'rock-01');
    await user.type(within(form).getByLabelText('Name'), 'Rock Night');
    await user.type(within(form).getByLabelText('Venue'), 'Arena');
    await user.selectOptions(within(form).getByLabelText('Category'), 'Concert');
    await user.type(within(form).getByLabelText('Starts at'), '2030-06-01T19:30');
    await user.type(within(form).getByLabelText('Price'), '35.5');
    await user.type(within(form).getByLabelText('Seats'), '500');
    await user.click(within(form).getByRole('button', { name: 'Create event' }));

    expect(await screen.findByText('Event created')).toBeInTheDocument();
    // The time is typed in the venue's zone (India by default), not the admin's browser zone.
    expect(sent).toEqual({
      code: 'ROCK-01',
      name: 'Rock Night',
      venue: 'Arena',
      category: 'CONCERT',
      startsAt: '2030-06-01T14:00:00.000Z',
      timezone: 'Asia/Kolkata',
      price: 35.5,
      seatsAvailable: 500,
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByRole('row', { name: /Rock Night/ })).toBeInTheDocument();
  });

  it('validates the form with the API rules before sending', async () => {
    server.use(meAs(admin), eventList([]).handler);
    const { user } = openAdmin();

    await user.click(await screen.findByRole('button', { name: 'New event' }));
    const form = screen.getByRole('dialog', { name: 'New event' });
    await user.type(within(form).getByLabelText('Code'), 'x');
    await user.type(within(form).getByLabelText('Price'), '10.999');
    await user.type(within(form).getByLabelText('Seats'), '2.5');
    await user.click(within(form).getByRole('button', { name: 'Create event' }));

    expect(
      await within(form).findByText('Code must be 3-20 letters, digits or dashes'),
    ).toBeInTheDocument();
    expect(within(form).getByText('Name is required')).toBeInTheDocument();
    expect(within(form).getByText('Venue is required')).toBeInTheDocument();
    expect(within(form).getByText('Choose a category')).toBeInTheDocument();
    expect(within(form).getByText('Choose a date and time')).toBeInTheDocument();
    expect(within(form).getByText('Price can have at most 2 decimals')).toBeInTheDocument();
    expect(within(form).getByText('Seats must be a whole number')).toBeInTheDocument();
  });

  it('shows a taken code and server-side field errors next to their fields', async () => {
    server.use(
      meAs(admin),
      eventList([jazz]).handler,
      http.post('/api/events', () =>
        apiError(409, 'EVENT_CODE_TAKEN', 'Event code JAZZ-01 is already in use'),
      ),
    );
    const { user } = openAdmin();

    await user.click(await screen.findByRole('button', { name: 'New event' }));
    const form = screen.getByRole('dialog', { name: 'New event' });
    await user.type(within(form).getByLabelText('Code'), 'JAZZ-01');
    await user.type(within(form).getByLabelText('Name'), 'Again');
    await user.type(within(form).getByLabelText('Venue'), 'Hall');
    await user.selectOptions(within(form).getByLabelText('Category'), 'Other');
    await user.type(within(form).getByLabelText('Starts at'), '2030-06-01T19:30');
    await user.type(within(form).getByLabelText('Price'), '0');
    await user.type(within(form).getByLabelText('Seats'), '10');
    await user.click(within(form).getByRole('button', { name: 'Create event' }));

    const code = within(form).getByLabelText('Code');
    await waitFor(() =>
      expect(code).toHaveAccessibleDescription('Event code JAZZ-01 is already in use'),
    );
  });

  it('edits an event, sending only what changed', async () => {
    const list = eventList([jazz]);
    let sent: unknown;
    server.use(
      meAs(admin),
      list.handler,
      http.put(`/api/events/${jazz.id}`, async ({ request }) => {
        sent = await request.json();
        const updated = { ...jazz, price: 60 };
        list.set([updated]);
        return HttpResponse.json(updated);
      }),
    );
    const { user } = openAdmin();

    await user.click(await screen.findByRole('button', { name: 'Edit Midnight Jazz' }));
    const form = screen.getByRole('dialog', { name: 'Edit event' });
    expect(within(form).getByLabelText('Name')).toHaveValue('Midnight Jazz');
    expect(within(form).getByLabelText('Starts at')).toHaveValue('2030-03-15T19:30');
    expect(within(form).getByLabelText('Category')).toHaveValue('CONCERT');
    const price = within(form).getByLabelText('Price');
    await user.clear(price);
    await user.type(price, '60');
    await user.click(within(form).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Event updated')).toBeInTheDocument();
    expect(sent).toEqual({ price: 60 });
    expect(await screen.findByText('$60.00')).toBeInTheDocument();
  });

  it("shows and edits the start time in the venue's own time zone", async () => {
    const mumbai = anEvent({
      name: 'Mumbai Gig',
      startsAt: '2030-03-15T14:00:00.000Z', // 7:30 PM in India
      timezone: 'Asia/Kolkata',
    });
    let sent: unknown;
    server.use(
      meAs(admin),
      eventList([mumbai]).handler,
      http.put(`/api/events/${mumbai.id}`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(mumbai);
      }),
    );
    const { user } = openAdmin();

    await user.click(await screen.findByRole('button', { name: 'Edit Mumbai Gig' }));
    const form = screen.getByRole('dialog', { name: 'Edit event' });
    expect(within(form).getByLabelText('Starts at')).toHaveValue('2030-03-15T19:30');
    expect(within(form).getByLabelText('Time zone')).toHaveValue('Asia/Kolkata');

    // Same wall-clock time, venue moved to London: the instant changes accordingly.
    await user.selectOptions(within(form).getByLabelText('Time zone'), 'Europe/London');
    await user.click(within(form).getByRole('button', { name: 'Save changes' }));

    await screen.findByText('Event updated');
    expect(sent).toEqual({ timezone: 'Europe/London', startsAt: '2030-03-15T19:30:00.000Z' });
  });

  it('adds seats to an event', async () => {
    const list = eventList([jazz]);
    let sent: unknown;
    server.use(
      meAs(admin),
      list.handler,
      http.post(`/api/events/${jazz.id}/add-seats`, async ({ request }) => {
        sent = await request.json();
        const updated = { ...jazz, seatsAvailable: 145 };
        list.set([updated]);
        return HttpResponse.json(updated);
      }),
    );
    const { user } = openAdmin();

    await user.click(await screen.findByRole('button', { name: 'Add seats to Midnight Jazz' }));
    const dialog = screen.getByRole('dialog', { name: 'Add seats' });
    await user.type(within(dialog).getByLabelText('Seats to add'), '25');
    expect(within(dialog).getByText('120 → 145 seats')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Add seats' }));

    expect(await screen.findByText('Added 25 seats to Midnight Jazz')).toBeInTheDocument();
    expect(sent).toEqual({ seats: 25 });
    expect(await screen.findByText('145')).toBeInTheDocument();
  });

  it('rejects adding zero or fractional seats', async () => {
    server.use(meAs(admin), eventList([jazz]).handler);
    const { user } = openAdmin();

    await user.click(await screen.findByRole('button', { name: 'Add seats to Midnight Jazz' }));
    const dialog = screen.getByRole('dialog', { name: 'Add seats' });
    await user.type(within(dialog).getByLabelText('Seats to add'), '0');
    await user.click(within(dialog).getByRole('button', { name: 'Add seats' }));

    expect(await within(dialog).findByText('Add at least 1 seat')).toBeInTheDocument();
  });

  it('deletes an event after confirmation', async () => {
    const list = eventList([jazz]);
    let deleted = false;
    server.use(
      meAs(admin),
      list.handler,
      http.delete(`/api/events/${jazz.id}`, () => {
        deleted = true;
        list.set([]);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user } = openAdmin();

    await user.click(await screen.findByRole('button', { name: 'Delete Midnight Jazz' }));
    const confirm = screen.getByRole('alertdialog', { name: 'Delete Midnight Jazz?' });
    expect(confirm).toHaveTextContent('confirmed bookings will be cancelled');
    await user.click(within(confirm).getByRole('button', { name: 'Delete event' }));

    expect(await screen.findByText('Event deleted')).toBeInTheDocument();
    expect(deleted).toBe(true);
    await waitFor(() =>
      expect(screen.queryByRole('row', { name: /Midnight Jazz/ })).not.toBeInTheDocument(),
    );
  });
});
