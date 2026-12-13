import { expect, test } from '@playwright/test';
import {
  bookViaApi,
  createUser,
  findEventId,
  getEvent,
  logIn,
  logInAsAdmin,
  unique,
} from './support.ts';

/** A value for <input type="datetime-local">: `days` from now at 19:30 local time. */
function localDateTime(days: number) {
  const d = new Date(Date.now() + days * 86_400_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T19:30`;
}

test.describe('admin manages events', () => {
  test('creates an event in the form, and customers can find and book it', async ({
    page,
    browser,
  }) => {
    const code = `ADM-${unique()}`.slice(0, 20);
    const name = `Admin Gig ${code}`;

    await logInAsAdmin(page);
    await page.getByRole('link', { name: 'Admin', exact: true }).click();
    await page.getByRole('button', { name: 'New event' }).click();
    const form = page.getByRole('dialog', { name: 'New event' });
    await form.getByLabel('Code').fill(code.toLowerCase());
    await form.getByLabel('Category').selectOption('THEATRE');
    await form.getByLabel('Name').fill(name);
    await form.getByLabel('Venue').fill('Main Stage');
    await form.getByLabel('Starts at').fill(localDateTime(20));
    await form.getByLabel('Price').fill('18.5');
    await form.getByLabel('Seats').fill('40');
    await form.getByRole('button', { name: 'Create event' }).click();

    await expect(page.getByText('Event created')).toBeVisible();
    const row = page.getByRole('row', { name: new RegExp(name) });
    await expect(row.getByText(code, { exact: true })).toBeVisible(); // upper-cased by the app

    // A customer sees it straight away.
    const customer = await createUser('Customer');
    const customerPage = await (await browser.newContext()).newPage();
    await logIn(customerPage, customer.email, customer.password);
    await customerPage.getByRole('searchbox', { name: 'Search events' }).fill(code);
    const card = customerPage.getByRole('article', { name });
    await expect(card.getByText('₹18.50')).toBeVisible();
    await expect(card.getByText('40 seats left')).toBeVisible();
  });

  test('rejects a duplicate event code on the code field', async ({ page }) => {
    await logInAsAdmin(page);
    await page.goto('/admin');
    const code = `DUP-${unique()}`.slice(0, 20);

    for (const attempt of [1, 2]) {
      await page.getByRole('button', { name: 'New event' }).click();
      const form = page.getByRole('dialog', { name: 'New event' });
      await form.getByLabel('Code').fill(code);
      await form.getByLabel('Category').selectOption('OTHER');
      await form.getByLabel('Name').fill(`Duplicate ${attempt}`);
      await form.getByLabel('Venue').fill('Hall');
      await form.getByLabel('Starts at').fill(localDateTime(10));
      await form.getByLabel('Price').fill('0');
      await form.getByLabel('Seats').fill('5');
      await form.getByRole('button', { name: 'Create event' }).click();
      if (attempt === 1) await expect(page.getByText('Event created')).toBeVisible();
    }

    const form = page.getByRole('dialog', { name: 'New event' });
    await expect(form.getByText(`Event code ${code} is already in use`)).toBeVisible();
    await expect(form.getByLabel('Code')).toHaveAttribute('aria-invalid', 'true');
  });

  test('edits, adds seats and deletes; deleting cancels customers’ bookings', async ({
    page,
    browser,
  }) => {
    await logInAsAdmin(page);
    await page.goto('/admin');
    const code = `EDT-${unique()}`.slice(0, 20);
    const name = `Editable ${code}`;
    await page.getByRole('button', { name: 'New event' }).click();
    const form = page.getByRole('dialog', { name: 'New event' });
    await form.getByLabel('Code').fill(code);
    await form.getByLabel('Category').selectOption('CONCERT');
    await form.getByLabel('Name').fill(name);
    await form.getByLabel('Venue').fill('Club');
    await form.getByLabel('Starts at').fill(localDateTime(15));
    await form.getByLabel('Price').fill('30');
    await form.getByLabel('Seats').fill('10');
    await form.getByRole('button', { name: 'Create event' }).click();
    await expect(page.getByText('Event created')).toBeVisible();
    const row = page.getByRole('row', { name: new RegExp(name) });

    // Edit the price.
    await row.getByRole('button', { name: `Edit ${name}` }).click();
    const edit = page.getByRole('dialog', { name: 'Edit event' });
    await edit.getByLabel('Price').fill('35');
    await edit.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Event updated')).toBeVisible();
    await expect(row.getByText('₹35.00')).toBeVisible();

    // A customer books 4 of the 10 seats.
    const customer = await createUser('Booker');
    const eventId = await findEventId(customer, code);
    expect((await bookViaApi(customer, eventId, 4)).status()).toBe(201);
    await page.reload();
    await expect(row.getByRole('cell', { name: '6', exact: true })).toBeVisible();

    // Add 5 seats.
    await row.getByRole('button', { name: `Add seats to ${name}` }).click();
    const seats = page.getByRole('dialog', { name: 'Add seats' });
    await seats.getByLabel('Seats to add').fill('5');
    await expect(seats.getByText('6 → 11 seats')).toBeVisible();
    await seats.getByRole('button', { name: 'Add seats' }).click();
    await expect(page.getByText(`Added 5 seats to ${name}`)).toBeVisible();
    expect((await getEvent(customer, eventId)).seatsAvailable).toBe(11);

    // Delete: the customer's booking is cancelled, and they can see why it went.
    await row.getByRole('button', { name: `Delete ${name}` }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete event' }).click();
    await expect(page.getByText('Event deleted')).toBeVisible();
    await expect(row).toHaveCount(0);

    const customerPage = await (await browser.newContext()).newPage();
    await logIn(customerPage, customer.email, customer.password);
    await customerPage.goto('/bookings');
    const history = customerPage.getByRole('list', { name: 'Past and cancelled' });
    await expect(history.getByText(name)).toBeVisible();
    await expect(history.getByText('Cancelled')).toBeVisible();
  });
});

test.describe('admin manages support staff', () => {
  test('adds a support agent, who can then log in and open the inbox', async ({
    page,
    browser,
  }) => {
    const email = `agent-${unique().toLowerCase()}@example.test`;
    const password = 'e2e-agent-pass-123';

    await logInAsAdmin(page);
    await page.goto('/admin');
    await page.getByRole('link', { name: 'Support staff' }).click();
    const form = page.getByRole('form', { name: 'Add a support agent' });
    await form.getByLabel('Name').fill('Agent Asha');
    await form.getByLabel('Email').fill(email);
    await form.getByLabel('Temporary password').fill(password);
    await form.getByRole('button', { name: 'Add agent' }).click();
    await expect(
      page.getByText('Agent Asha can now log in and answer support requests.'),
    ).toBeVisible();
    const row = page.getByRole('list', { name: 'Team' }).getByRole('listitem').filter({
      hasText: email,
    });
    await expect(row.getByText('Support', { exact: true })).toBeVisible();

    // The new agent logs in: they get the Inbox, but not the admin screens.
    const agentPage = await (await browser.newContext()).newPage();
    await logIn(agentPage, email, password);
    await expect(agentPage.getByRole('link', { name: 'Admin', exact: true })).toHaveCount(0);
    await agentPage.getByRole('link', { name: 'Inbox' }).click();
    await expect(agentPage.getByRole('heading', { name: 'Support inbox' })).toBeVisible();
  });
});
