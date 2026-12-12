import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { server } from '../../../test/msw-server';
import { alice, anEvent, eventSearch, meAs } from '../../../test/fixtures';
import { renderApp } from '../../../test/render';

const locatedIn = (country: string, timeZone: string, currency: string) =>
  http.get('/api/locale', () => HttpResponse.json({ country, timeZone, currency }));
const rates = http.get('/api/rates', () =>
  HttpResponse.json({
    base: 'INR',
    rates: { INR: 1, GBP: 0.0095, USD: 0.012, AED: 0.044 },
    updatedAt: '2030-01-01T00:00:00.000Z',
  }),
);

const gig = anEvent({ name: 'Mumbai Gig', price: 4200, timezone: 'Asia/Kolkata' });

describe('local currency and time, from the visitor location', () => {
  it('shows the rupee price with an approximate local price for visitors abroad', async () => {
    server.use(
      meAs(alice),
      locatedIn('GB', 'Europe/London', 'GBP'),
      rates,
      eventSearch([gig]).handler,
    );

    renderApp('/', { token: 't' });

    const card = await screen.findByRole('article', { name: 'Mumbai Gig' });
    expect(within(card).getByText('₹4,200.00')).toBeInTheDocument();
    expect(await within(card).findByText('≈ £39.90')).toBeInTheDocument();
  });

  it('shows rupees only to visitors in India', async () => {
    server.use(
      meAs(alice),
      locatedIn('IN', 'Asia/Kolkata', 'INR'),
      rates,
      eventSearch([gig]).handler,
    );

    renderApp('/', { token: 't' });

    const card = await screen.findByRole('article', { name: 'Mumbai Gig' });
    expect(within(card).getByText('₹4,200.00')).toBeInTheDocument();
    expect(within(card).queryByText(/≈/)).not.toBeInTheDocument();
  });

  it('lets the visitor pick another currency, and remembers the choice', async () => {
    server.use(
      meAs(alice),
      locatedIn('GB', 'Europe/London', 'GBP'),
      rates,
      eventSearch([gig]).handler,
    );
    const { user } = renderApp('/', { token: 't' });

    const picker = await screen.findByRole('combobox', { name: 'Currency' });
    await waitFor(() => expect(picker).toHaveValue('GBP'));
    await user.selectOptions(picker, 'USD');

    const card = screen.getByRole('article', { name: 'Mumbai Gig' });
    expect(await within(card).findByText('≈ $50.40')).toBeInTheDocument();
    expect(localStorage.getItem('stubly.currency')).toBe('USD');
  });

  it('uses the time zone from the visitor location for "your time"', async () => {
    server.use(
      meAs(alice),
      locatedIn('US', 'America/New_York', 'USD'),
      rates,
      eventSearch([
        anEvent({
          name: 'Mumbai Gig',
          startsAt: '2030-03-15T14:00:00.000Z',
          timezone: 'Asia/Kolkata',
        }),
      ]).handler,
    );

    renderApp('/', { token: 't' }); // the test browser itself is in UTC

    const card = await screen.findByRole('article', { name: 'Mumbai Gig' });
    expect(await within(card).findByText(/10:00\s?AM your time/)).toBeInTheDocument();
  });

  it('falls back to rupees when the visitor cannot be located', async () => {
    server.use(meAs(alice), eventSearch([gig]).handler); // default: location unknown

    renderApp('/', { token: 't' });

    const card = await screen.findByRole('article', { name: 'Mumbai Gig' });
    expect(within(card).getByText('₹4,200.00')).toBeInTheDocument();
    expect(within(card).queryByText(/≈/)).not.toBeInTheDocument();
  });
});
