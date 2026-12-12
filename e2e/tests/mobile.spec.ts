import { expect, test } from '@playwright/test';
import { createEvent, createUser, logIn } from './support.ts';

// Runs only in the "mobile" project (Pixel 7 viewport and touch).
test('on a phone: bottom tab bar, and booking works in the bottom sheet', async ({ page }) => {
  const event = await createEvent({ seatsAvailable: 8 });
  const user = await createUser('Phone User');
  await logIn(page, user.email, user.password);

  // The header keeps the account menu on screen; navigation sits at the bottom.
  const nav = page.getByRole('navigation', { name: 'Main' });
  const viewport = page.viewportSize()!;
  const navBox = (await nav.boundingBox())!;
  expect(navBox.y + navBox.height).toBeGreaterThan(viewport.height - 2);
  await expect(page.getByRole('button', { name: /account menu/i })).toBeInViewport();

  await page.getByRole('searchbox', { name: 'Search events' }).fill(event.code);
  const card = page.getByRole('article', { name: event.name });
  await card.getByRole('button', { name: `Book tickets for ${event.name}` }).tap();
  const dialog = page.getByRole('dialog', { name: `Book ${event.name}` });
  await dialog.getByRole('button', { name: 'Confirm booking' }).tap();
  await expect(dialog.getByRole('heading', { name: "You're going!" })).toBeVisible();

  await dialog.getByRole('link', { name: 'View my bookings' }).tap();
  await expect(nav.getByRole('link', { name: 'My bookings' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('list', { name: 'Upcoming' }).getByText(event.name)).toBeVisible();

  // Nothing overflows sideways.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
