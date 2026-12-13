import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { server } from '../../../test/msw-server';
import { aMyBooking, alice, anEvent, apiError, meAs, onePage } from '../../../test/fixtures';
import { renderApp } from '../../../test/render';
import type { MyBooking } from '../../lib/types';

const jazz = anEvent({
  name: 'Midnight Jazz',
  venue: 'Blue Room',
  startsAt: '2030-03-15T19:30:00.000Z',
});
const derby = anEvent({
  name: 'Derby Day',
  category: 'SPORTS',
  startsAt: '2029-12-01T15:00:00.000Z',
});

function myBookings(initial: MyBooking[]) {
  let rows = initial;
  let loads = 0;
  return {
    handler: http.get('/api/bookings/me', () => {
      loads += 1;
      return HttpResponse.json(onePage(rows));
    }),
    set: (next: MyBooking[]) => (rows = next),
    loads: () => loads,
  };
}

describe('My bookings', () => {
  it('lists upcoming bookings separately from past and cancelled ones', async () => {
    const upcoming = aMyBooking(jazz, { tickets: 2, unitPrice: 49.5, totalPrice: 99 });
    const past = aMyBooking(derby, { canCancel: false });
    const cancelled = aMyBooking(jazz, {
      status: 'CANCELLED',
      canCancel: false,
      cancelledAt: '2030-01-05T09:00:00.000Z',
    });
    server.use(meAs(alice), myBookings([upcoming, past, cancelled]).handler);

    renderApp('/bookings', { token: 't' });

    const upcomingList = await screen.findByRole('list', { name: 'Upcoming' });
    const row = within(upcomingList).getByRole('listitem');
    expect(within(row).getByText('Midnight Jazz')).toBeInTheDocument();
    expect(within(row).getByText('2 tickets · ₹99.00')).toBeInTheDocument();
    expect(within(row).getByText(/Fri, Mar 15, 2030/)).toBeInTheDocument();
    expect(
      within(row).getByRole('button', { name: 'Cancel booking for Midnight Jazz' }),
    ).toBeEnabled();

    const history = within(screen.getByRole('list', { name: 'Past and cancelled' })).getAllByRole(
      'listitem',
    );
    expect(history).toHaveLength(2);
    expect(within(history[0]!).getByText('Attended')).toBeInTheDocument();
    expect(within(history[1]!).getByText('Cancelled')).toBeInTheDocument();
    expect(
      within(history[0]!).queryByRole('button', { name: /cancel booking/i }),
    ).not.toBeInTheDocument();
  });

  it('cancels a booking after confirmation', async () => {
    const booking = aMyBooking(jazz, { tickets: 2, totalPrice: 50 });
    const list = myBookings([booking]);
    let cancelledId: string | undefined;
    server.use(
      meAs(alice),
      list.handler,
      http.post('/api/bookings/:id/cancel', ({ params }) => {
        cancelledId = params.id as string;
        list.set([
          {
            ...booking,
            status: 'CANCELLED',
            canCancel: false,
            cancelledAt: '2030-01-05T09:00:00.000Z',
          },
        ]);
        return HttpResponse.json({ ...booking, status: 'CANCELLED' });
      }),
    );
    const { user } = renderApp('/bookings', { token: 't' });

    await user.click(
      await screen.findByRole('button', { name: 'Cancel booking for Midnight Jazz' }),
    );
    const confirm = screen.getByRole('alertdialog', { name: 'Cancel this booking?' });
    expect(confirm).toHaveTextContent('2 tickets for Midnight Jazz');
    await user.click(within(confirm).getByRole('button', { name: 'Yes, cancel' }));

    expect(
      await screen.findByText('Booking cancelled. Your seats are released.'),
    ).toBeInTheDocument();
    expect(cancelledId).toBe(booking.id);
    const history = await screen.findByRole('list', { name: 'Past and cancelled' });
    expect(within(history).getByText('Cancelled')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Upcoming' })).not.toBeInTheDocument();
  });

  it('keeps the booking when the user changes their mind', async () => {
    server.use(meAs(alice), myBookings([aMyBooking(jazz)]).handler);
    const { user } = renderApp('/bookings', { token: 't' });

    await user.click(
      await screen.findByRole('button', { name: 'Cancel booking for Midnight Jazz' }),
    );
    await user.click(screen.getByRole('button', { name: 'Keep booking' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('shows why a cancellation failed and refreshes the list', async () => {
    const list = myBookings([aMyBooking(jazz)]);
    server.use(
      meAs(alice),
      list.handler,
      http.post('/api/bookings/:id/cancel', () =>
        apiError(
          409,
          'EVENT_ALREADY_STARTED',
          'Bookings cannot be cancelled after the event has started',
        ),
      ),
    );
    const { user } = renderApp('/bookings', { token: 't' });

    await user.click(
      await screen.findByRole('button', { name: 'Cancel booking for Midnight Jazz' }),
    );
    await user.click(screen.getByRole('button', { name: 'Yes, cancel' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Bookings cannot be cancelled after the event has started',
    );
    await waitFor(() => expect(list.loads()).toBeGreaterThan(1));
  });

  it('invites the user to browse events when they have no bookings', async () => {
    server.use(meAs(alice), myBookings([]).handler);

    renderApp('/bookings', { token: 't' });

    expect(await screen.findByRole('heading', { name: 'No bookings yet' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse events' })).toHaveAttribute('href', '/');
  });
});

describe('my bookings: many of them', () => {
  it('comes in pages', async () => {
    const show = anEvent({ name: 'Show' });
    server.use(
      meAs(alice),
      http.get('/api/bookings/me', ({ request }) => {
        const n = Number(new URL(request.url).searchParams.get('page') ?? '1');
        const booking = aMyBooking({ ...show, name: `Show ${n}` });
        return HttpResponse.json({
          data: [booking],
          meta: { page: n, pageSize: 20, total: 40, totalPages: 2 },
        });
      }),
    );
    const { user } = renderApp('/bookings', { token: 't' });

    expect(await screen.findByText('Show 1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('Show 2')).toBeInTheDocument();
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();
  });
});
