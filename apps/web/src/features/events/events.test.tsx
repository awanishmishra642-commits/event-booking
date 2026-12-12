import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { server } from '../../../test/msw-server';
import { alice, anEvent, apiError, eventSearch, meAs } from '../../../test/fixtures';
import { renderApp } from '../../../test/render';

const asAlice = (path = '/') => renderApp(path, { token: 't' });

describe('events dashboard', () => {
  it('shows upcoming events as cards with date, venue, price and seats left', async () => {
    const search = eventSearch([
      anEvent({
        name: 'Midnight Jazz',
        venue: 'Blue Room',
        category: 'CONCERT',
        startsAt: '2030-03-15T19:30:00.000Z',
        price: 49.5,
        seatsAvailable: 120,
      }),
      anEvent({ name: 'DevConf', category: 'CONFERENCE', price: 0 }),
    ]);
    server.use(meAs(alice), search.handler);

    asAlice();

    const card = await screen.findByRole('article', { name: 'Midnight Jazz' });
    expect(within(card).getByText('Blue Room')).toBeInTheDocument();
    expect(within(card).getByText('Concert')).toBeInTheDocument();
    expect(within(card).getByText('$49.50')).toBeInTheDocument();
    expect(within(card).getByText('120 seats left')).toBeInTheDocument();
    expect(within(card).getByText(/Fri, Mar 15, 2030/)).toBeInTheDocument();
    expect(within(card).getByText(/7:30\s?PM/)).toBeInTheDocument();
    expect(
      within(screen.getByRole('article', { name: 'DevConf' })).getByText('Free'),
    ).toBeInTheDocument();
    expect(search.last()?.get('pageSize')).toBe('12');
  });

  it("shows the venue's local time, plus the viewer's own time when it differs", async () => {
    server.use(
      meAs(alice),
      eventSearch([
        anEvent({
          name: 'Mumbai Gig',
          startsAt: '2030-03-15T14:00:00.000Z',
          timezone: 'Asia/Kolkata',
        }),
        anEvent({ name: 'Local Gig', startsAt: '2030-03-15T14:00:00.000Z', timezone: 'UTC' }),
      ]).handler,
    );

    asAlice(); // the test browser is in UTC

    const mumbai = await screen.findByRole('article', { name: 'Mumbai Gig' });
    expect(within(mumbai).getByText(/7:30\s?PM IST/)).toBeInTheDocument();
    expect(within(mumbai).getByText(/2:00\s?PM your time/)).toBeInTheDocument();

    const local = screen.getByRole('article', { name: 'Local Gig' });
    expect(within(local).getByText(/2:00\s?PM UTC/)).toBeInTheDocument();
    expect(within(local).queryByText(/your time/)).not.toBeInTheDocument();
  });

  it('flags low availability and disables booking when sold out', async () => {
    server.use(
      meAs(alice),
      eventSearch([
        anEvent({ name: 'Almost Gone', seatsAvailable: 3 }),
        anEvent({ name: 'Packed', seatsAvailable: 0 }),
      ]).handler,
    );

    asAlice();

    const almost = await screen.findByRole('article', { name: 'Almost Gone' });
    expect(within(almost).getByText('Only 3 left')).toBeInTheDocument();
    expect(
      within(almost).getByRole('button', { name: 'Book tickets for Almost Gone' }),
    ).toBeEnabled();
    const packed = screen.getByRole('article', { name: 'Packed' });
    expect(within(packed).getByText('Sold out')).toBeInTheDocument();
    expect(within(packed).getByRole('button', { name: 'Sold out' })).toBeDisabled();
  });

  it('searches as you type and keeps the search in the URL', async () => {
    const search = eventSearch([]);
    server.use(meAs(alice), search.handler);
    const { user, router } = asAlice();

    await user.type(await screen.findByRole('searchbox', { name: 'Search events' }), 'jazz');

    await waitFor(() => expect(search.last()?.get('q')).toBe('jazz'));
    expect(router.state.location.search).toBe('?q=jazz');
  });

  it('filters by category with toggle chips', async () => {
    const search = eventSearch([]);
    server.use(meAs(alice), search.handler);
    const { user, router } = asAlice();

    const chip = await screen.findByRole('button', { name: 'Sports' });
    await user.click(chip);

    await waitFor(() => expect(search.last()?.get('category')).toBe('SPORTS'));
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    expect(router.state.location.search).toBe('?category=SPORTS');

    await user.click(screen.getByRole('button', { name: 'All' }));
    await waitFor(() => expect(search.last()?.has('category')).toBe(false));
  });

  it('applies venue, date and price filters', async () => {
    const search = eventSearch([]);
    server.use(meAs(alice), search.handler);
    const { user } = asAlice();

    await user.click(await screen.findByRole('button', { name: /more filters/i }));
    await user.type(screen.getByLabelText('Venue'), 'Arena');
    await user.type(screen.getByLabelText('From'), '2030-02-01');
    await user.type(screen.getByLabelText('To'), '2030-02-28');
    await user.type(screen.getByLabelText('Min price'), '10');
    await user.type(screen.getByLabelText('Max price'), '80');

    await waitFor(() => {
      const q = search.last();
      expect(q?.get('venue')).toBe('Arena');
      expect(q?.get('from')).toBe('2030-02-01T00:00:00.000Z');
      expect(q?.get('to')).toBe('2030-02-28T23:59:59.999Z');
      expect(q?.get('minPrice')).toBe('10');
      expect(q?.get('maxPrice')).toBe('80');
    });
  });

  it('restores filters from a shared link', async () => {
    const search = eventSearch([]);
    server.use(meAs(alice), search.handler);

    asAlice('/?q=rock&category=CONCERT&minPrice=5&page=2');

    await waitFor(() =>
      expect(search.last()?.toString()).toBe(
        'q=rock&category=CONCERT&minPrice=5&page=2&pageSize=12',
      ),
    );
    expect(await screen.findByRole('searchbox', { name: 'Search events' })).toHaveValue('rock');
    expect(screen.getByRole('button', { name: 'Concert' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('says when nothing matches and lets the user clear filters', async () => {
    const search = eventSearch([]);
    server.use(meAs(alice), search.handler);
    const { user, router } = asAlice('/?q=nothing-like-this');

    expect(
      await screen.findByRole('heading', { name: 'No events match your search' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(router.state.location.search).toBe('');
    await waitFor(() => expect(search.last()?.has('q')).toBe(false));
  });

  it('shows a helpful message when there are no upcoming events at all', async () => {
    server.use(meAs(alice), eventSearch([]).handler);

    asAlice();

    expect(
      await screen.findByRole('heading', { name: 'No upcoming events yet' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('shows errors with a retry button', async () => {
    let calls = 0;
    server.use(
      meAs(alice),
      http.get('/api/events/search', () => {
        calls += 1;
        return calls === 1
          ? apiError(500, 'INTERNAL_ERROR', 'Something went wrong')
          : HttpResponse.json({
              data: [anEvent({ name: 'Back Online' })],
              meta: { page: 1, pageSize: 12, total: 1, totalPages: 1 },
            });
      }),
    );
    const { user } = asAlice();

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load events");
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('article', { name: 'Back Online' })).toBeInTheDocument();
  });

  it('pages through results', async () => {
    const search = eventSearch([anEvent()], { page: 1, total: 30, totalPages: 3 });
    server.use(meAs(alice), search.handler);
    const { user, router } = asAlice();

    const pagination = await screen.findByRole('navigation', { name: 'Pagination' });
    expect(within(pagination).getByText('Page 1 of 3')).toBeInTheDocument();
    expect(within(pagination).getByRole('button', { name: 'Previous page' })).toBeDisabled();
    await user.click(within(pagination).getByRole('button', { name: 'Next page' }));

    expect(router.state.location.search).toBe('?page=2');
    await waitFor(() => expect(search.last()?.get('page')).toBe('2'));
  });

  it('starts again from page 1 when a filter changes', async () => {
    const search = eventSearch([]);
    server.use(meAs(alice), search.handler);
    const { user, router } = asAlice('/?page=3');

    await user.click(await screen.findByRole('button', { name: 'Theatre' }));

    expect(router.state.location.search).toBe('?category=THEATRE');
  });
});
