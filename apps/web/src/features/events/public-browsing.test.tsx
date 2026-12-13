import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { server } from '../../../test/msw-server';
import { alice, anEvent, apiError, eventSearch, meAs } from '../../../test/fixtures';
import { renderApp } from '../../../test/render';

const gig = anEvent({ name: 'Big Gig', venue: 'Arena', price: 500, seatsAvailable: 80 });
const oneEvent = http.get('/api/events/:id', ({ params }) =>
  params.id === gig.id ? HttpResponse.json(gig) : apiError(404, 'NOT_FOUND', 'Event not found'),
);

describe('visitors browse without an account', () => {
  it('shows the events to a visitor, with Log in and Sign up in the header', async () => {
    server.use(eventSearch([gig]).handler);

    renderApp('/');

    expect(await screen.findByRole('article', { name: 'Big Gig' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/register');
    expect(screen.queryByRole('link', { name: 'My bookings' })).not.toBeInTheDocument();
  });

  it('asks a visitor to log in to book, then brings them back to the booking', async () => {
    server.use(
      eventSearch([gig]).handler,
      oneEvent,
      http.post('/api/auth/login', () => HttpResponse.json({ user: alice, token: 'x' })),
    );
    const { user, router } = renderApp('/');

    await user.click(await screen.findByRole('button', { name: 'Book tickets for Big Gig' }));
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Email'), 'alice@example.com');
    await user.type(screen.getByLabelText('Password'), 'Sup3r-secret');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    await waitFor(() => expect(router.state.location.pathname).toBe(`/events/${gig.id}`));
    expect(await screen.findByRole('dialog', { name: 'Book Big Gig' })).toBeInTheDocument();
  });
});

describe('event page', () => {
  it('opens from a card and shows the details, with booking', async () => {
    server.use(meAs(alice), eventSearch([gig]).handler, oneEvent);
    const { user, router } = renderApp('/', { token: 't' });

    const card = await screen.findByRole('article', { name: 'Big Gig' });
    await user.click(within(card).getByRole('link', { name: 'Big Gig' }));

    await waitFor(() => expect(router.state.location.pathname).toBe(`/events/${gig.id}`));
    expect(await screen.findByRole('heading', { level: 1, name: 'Big Gig' })).toBeInTheDocument();
    expect(screen.getByText('Arena')).toBeInTheDocument();
    expect(screen.getByText('₹500.00')).toBeInTheDocument();
    expect(screen.getByText('80 seats left')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /All events/ })).toHaveAttribute('href', '/');
    await user.click(screen.getByRole('button', { name: 'Book tickets for Big Gig' }));
    expect(await screen.findByRole('dialog', { name: 'Book Big Gig' })).toBeInTheDocument();
  });

  it('can be shared: a visitor opens the link directly', async () => {
    server.use(oneEvent);

    renderApp(`/events/${gig.id}`);

    expect(await screen.findByRole('heading', { level: 1, name: 'Big Gig' })).toBeInTheDocument();
  });

  it('says when an event does not exist (or was removed)', async () => {
    server.use(oneEvent);

    renderApp('/events/00000000-0000-4000-8000-999999999999');

    expect(await screen.findByRole('heading', { name: 'Event not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /See all events/ })).toHaveAttribute('href', '/');
  });
});
