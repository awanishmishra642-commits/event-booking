import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createEvent, createUser, logIn, logInAsAdmin } from './support.ts';

/** Fails on any WCAG 2.1 A/AA violation axe can detect, with a readable summary. */
async function expectNoViolations(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const summary = violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.nodes
        .map((n) => {
          // For contrast failures, show the colours axe measured.
          const data = n.any[0]?.data as { fgColor?: string; bgColor?: string } | undefined;
          const colours = data?.fgColor ? ` [${data.fgColor} on ${data.bgColor}]` : '';
          return `${n.target.join(' ')}${colours}`;
        })
        .join(', ')}`,
  );
  expect(summary, `${label}: accessibility violations`).toEqual([]);
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`accessibility, ${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('stubly.theme', t), theme);
      // Colour transitions (e.g. the nav pill fading after a page change) would let axe
      // measure an in-between colour on slow machines. With reduced motion the app's CSS
      // makes transitions instant, so axe checks the colours users actually settle on.
      await page.emulateMedia({ reducedMotion: 'reduce' });
    });

    test('login and register pages', async ({ page }) => {
      await page.goto('/login');
      await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
      await expectNoViolations(page, 'login');

      await page.getByRole('button', { name: 'Log in' }).click(); // show validation errors too
      await expect(page.getByText('Email is required')).toBeVisible();
      await expectNoViolations(page, 'login with errors');

      await page.goto('/register');
      // Wait for the rendered page, as every other check does, before axe measures colours.
      await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();
      await expectNoViolations(page, 'register');
    });

    test('events, booking dialog and My bookings', async ({ page }) => {
      const event = await createEvent({ seatsAvailable: 5 });
      await createEvent({ name: 'Sold out show', seatsAvailable: 0 });
      const user = await createUser('Axe User');
      await logIn(page, user.email, user.password);
      await expect(page.getByRole('article').first()).toBeVisible();
      await expectNoViolations(page, 'events dashboard');

      await page.getByRole('searchbox', { name: 'Search events' }).fill(event.code);
      await page.getByRole('button', { name: `Book tickets for ${event.name}` }).click();
      await expectNoViolations(page, 'booking dialog');
      await page.getByRole('dialog').getByRole('button', { name: 'Confirm booking' }).click();
      await expect(page.getByRole('heading', { name: "You're going!" })).toBeVisible();
      await expectNoViolations(page, 'booking confirmation');

      await page.getByRole('link', { name: 'View my bookings' }).click();
      await expect(page.getByRole('list', { name: 'Upcoming' })).toBeVisible();
      await expectNoViolations(page, 'my bookings');
    });

    test('admin screens', async ({ page }) => {
      await createEvent();
      await logInAsAdmin(page);
      await page.goto('/admin');
      await expect(page.getByRole('table')).toBeVisible();
      await expectNoViolations(page, 'admin table');

      await page.getByRole('button', { name: 'New event' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Create event' }).click();
      await expect(page.getByText('Name is required')).toBeVisible();
      await expectNoViolations(page, 'event form with errors');

      await page.keyboard.press('Escape');
      await page.getByRole('link', { name: 'Support staff' }).click();
      await expect(page.getByRole('list', { name: 'Team' })).toBeVisible();
      await page.getByRole('button', { name: 'Add agent' }).click();
      await expect(page.getByText('Name is required')).toBeVisible();
      await expectNoViolations(page, 'support staff with errors');
    });

    test('support page and inbox', async ({ page }) => {
      const event = await createEvent();
      const user = await createUser('Help Seeker');
      await logIn(page, user.email, user.password);
      await page.goto(`/support?event=${event.id}`);
      await expect(page.getByLabel('Event')).toHaveValue(event.id);
      await page.getByRole('button', { name: 'Send request' }).click();
      await expect(page.getByText('Tell us what you need')).toBeVisible();
      await expectNoViolations(page, 'support form with errors');

      await page.getByLabel('Message').fill('Twelve of us, please');
      await page.getByLabel('Tickets').fill('12');
      await page.getByRole('button', { name: 'Send request' }).click();
      await expect(page.getByRole('list', { name: 'Your requests' })).toBeVisible();
      await expectNoViolations(page, 'support requests');

      await page.getByRole('button', { name: /account menu/i }).click();
      await page.getByRole('menuitem', { name: /log out/i }).click();
      await logInAsAdmin(page);
      await page.goto('/support/inbox');
      await expect(page.getByRole('list', { name: 'Open requests' })).toBeVisible();
      await expectNoViolations(page, 'support inbox');
    });
  });
}
