import { expect, test, type Page } from '@playwright/test';
import { bookViaApi, createEvent, createUser, getEvent, logIn } from './support.ts';

/** Finds an event's card on the dashboard by searching for its unique code. */
async function findCard(page: Page, code: string, name: string) {
  await page.getByRole('searchbox', { name: 'Search events' }).fill(code);
  const card = page.getByRole('article', { name });
  await expect(card).toBeVisible();
  return card;
}

test.describe('booking tickets', () => {
  test('book, see it in My bookings, cancel, and the seats come back', async ({ page }) => {
    const event = await createEvent({ price: 25, seatsAvailable: 50 });
    const user = await createUser('Arjun Mehta');
    await logIn(page, user.email, user.password);

    const card = await findCard(page, event.code, event.name);
    await expect(card.getByText('50 seats left')).toBeVisible();
    await card.getByRole('button', { name: `Book tickets for ${event.name}` }).click();

    const dialog = page.getByRole('dialog', { name: `Book ${event.name}` });
    await dialog.getByRole('button', { name: 'Add a ticket' }).click();
    await expect(dialog.getByText('₹50.00')).toBeVisible();
    await dialog.getByRole('button', { name: 'Confirm booking' }).click();

    await expect(dialog.getByRole('heading', { name: "You're going!" })).toBeVisible();
    await expect(dialog.getByText('2 tickets · ₹50.00')).toBeVisible();
    await expect(card.getByText('48 seats left')).toBeVisible();

    await dialog.getByRole('link', { name: 'View my bookings' }).click();
    const upcoming = page.getByRole('list', { name: 'Upcoming' });
    await expect(upcoming.getByText(event.name)).toBeVisible();
    await expect(upcoming.getByText('2 tickets · ₹50.00')).toBeVisible();

    await page.getByRole('button', { name: `Cancel booking for ${event.name}` }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Yes, cancel' }).click();

    await expect(page.getByText('Booking cancelled. Your seats are released.')).toBeVisible();
    const history = page.getByRole('list', { name: 'Past and cancelled' });
    await expect(history.getByText('Cancelled')).toBeVisible();
    expect((await getEvent(user, event.id)).seatsAvailable).toBe(50);
  });

  test('explains when someone else takes the seats first, without overbooking', async ({
    page,
  }) => {
    const event = await createEvent({ seatsAvailable: 3 });
    const [buyer, rival] = await Promise.all([createUser('Buyer'), createUser('Rival')]);
    await logIn(page, buyer.email, buyer.password);

    const card = await findCard(page, event.code, event.name);
    await card.getByRole('button', { name: `Book tickets for ${event.name}` }).click();
    const dialog = page.getByRole('dialog', { name: `Book ${event.name}` });
    await dialog.getByLabel('Tickets').fill('3');

    // While the buyer is deciding, someone else books 2 of the 3 seats.
    expect((await bookViaApi(rival, event.id, 2)).status()).toBe(201);
    await dialog.getByRole('button', { name: 'Confirm booking' }).click();

    await expect(dialog.getByRole('alert')).toHaveText('Only 1 seat left');
    await dialog.getByLabel('Tickets').fill('1');
    await dialog.getByRole('button', { name: 'Confirm booking' }).click();
    await expect(dialog.getByRole('heading', { name: "You're going!" })).toBeVisible();

    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(card.getByRole('button', { name: 'Sold out' })).toBeDisabled();
    expect((await getEvent(buyer, event.id)).seatsAvailable).toBe(0);
  });

  test('two people grabbing the last seat at the same moment: exactly one gets it', async ({
    browser,
  }) => {
    const event = await createEvent({ seatsAvailable: 1 });
    const people = await Promise.all([createUser('First'), createUser('Second')]);
    const pages = await Promise.all(
      people.map(async (person) => {
        const page = await (await browser.newContext()).newPage();
        await logIn(page, person.email, person.password);
        const card = await findCard(page, event.code, event.name);
        await card.getByRole('button', { name: `Book tickets for ${event.name}` }).click();
        return page;
      }),
    );

    await Promise.all(
      pages.map((page) => page.getByRole('button', { name: 'Confirm booking' }).click()),
    );

    const outcomes = await Promise.all(
      pages.map(async (page) => {
        const success = page.getByRole('heading', { name: "You're going!" });
        const refused = page.getByRole('dialog').getByRole('alert');
        await expect(success.or(refused)).toBeVisible();
        return (await success.isVisible()) ? 'booked' : await refused.innerText();
      }),
    );

    expect(outcomes.filter((o) => o === 'booked')).toHaveLength(1);
    expect(outcomes).toContain('This event is sold out');
    expect((await getEvent(people[0]!, event.id)).seatsAvailable).toBe(0);
  });
});
