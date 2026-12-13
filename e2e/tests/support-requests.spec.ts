import { expect, test, type Page } from '@playwright/test';
import { createEvent, createSupportAgent, createUser, logIn } from './support.ts';

/** The first (outer) list item: request cards contain their own conversation list. */
const card = (page: Page, list: string, text: string) =>
  page.getByRole('list', { name: list }).getByRole('listitem').filter({ hasText: text }).first();

test.describe('support requests', () => {
  test('a group booking: chat, support books it, adjusted, on the account, resolve, reopen, close', async ({
    browser,
  }) => {
    test.slow(); // a long journey across two browsers
    const event = await createEvent({ seatsAvailable: 200 });
    const customer = await createUser('Priya Group');
    const agent = await createSupportAgent();

    // The customer tries to book 12, hits the 10-ticket limit and asks support instead.
    const customerPage = await (await browser.newContext()).newPage();
    await logIn(customerPage, customer.email, customer.password);
    await customerPage.getByRole('searchbox', { name: 'Search events' }).fill(event.code);
    await customerPage.getByRole('button', { name: `Book tickets for ${event.name}` }).click();
    const dialog = customerPage.getByRole('dialog');
    await dialog.getByLabel('Tickets').fill('12');
    await dialog.getByRole('button', { name: 'Confirm booking' }).click();
    await dialog.getByRole('link', { name: 'Ask for a group booking' }).click();

    await expect(customerPage.getByRole('heading', { name: 'Contact support' })).toBeVisible();
    await expect(customerPage.getByLabel('Event')).toHaveValue(event.id);
    await expect(customerPage.getByLabel('Account email')).toHaveValue(customer.email);
    await customerPage.getByLabel('Tickets').fill('25');
    await customerPage.getByLabel('Message').fill('Team outing, seats together please');
    await customerPage.getByRole('button', { name: 'Send request' }).click();
    const mine = card(customerPage, 'Your requests', 'Team outing');
    await expect(mine.getByText(`Group booking · ${event.name} · 25 tickets`)).toBeVisible();

    // Support replies without closing it, then books the tickets on the customer's account.
    const agentPage = await (await browser.newContext()).newPage();
    await logIn(agentPage, agent.email, agent.password);
    await agentPage.getByRole('link', { name: 'Inbox' }).click();
    const inbox = card(agentPage, 'Open requests', customer.email);
    await inbox.getByLabel(`Reply to ${customer.name}`).fill('Front block OK?');
    await inbox.getByRole('button', { name: 'Send reply' }).click();
    await expect(inbox.getByText('Front block OK?')).toBeVisible();
    const book = inbox.getByRole('form', { name: 'Book tickets' });
    await expect(book.getByLabel('Book on account')).toHaveValue(customer.email);
    await book.getByLabel('Tickets to book').fill('26'); // agreed in the chat
    await book.getByRole('button', { name: 'Book tickets' }).click();
    await expect(
      inbox.getByText(`Booked 26 tickets for ${event.name} on ${customer.email}.`),
    ).toBeVisible();

    // The customer sees the chat and the booking, which is in their My bookings.
    await customerPage.reload();
    await expect(mine.getByText('Front block OK?')).toBeVisible();
    await mine.getByLabel('Your message').fill('Perfect, thanks');
    await mine.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(mine.getByText('Perfect, thanks')).toBeVisible();
    await mine.getByRole('link', { name: 'See My bookings' }).click();
    await expect(
      customerPage.getByRole('list', { name: 'Upcoming' }).getByText(event.name),
    ).toBeVisible();

    // Support resolves; the customer says it is not solved, so it reopens.
    await agentPage.reload();
    await inbox.getByRole('button', { name: 'Mark as resolved' }).click();
    await expect(agentPage.getByText(/Marked as resolved/)).toBeVisible();
    await customerPage.goto('/support');
    await mine.getByRole('button', { name: 'No, reopen it' }).click();
    await mine.getByLabel("What's still wrong?").fill('Need one wheelchair space too');
    await mine.getByRole('button', { name: 'Reopen request' }).click();
    await expect(mine.getByText('Open', { exact: true })).toBeVisible();

    // Support sorts it and resolves again; this time the customer confirms and it closes.
    await agentPage.reload();
    await expect(inbox.getByText('Need one wheelchair space too')).toBeVisible();
    await inbox.getByLabel(`Reply to ${customer.name}`).fill('Added a wheelchair space.');
    await inbox.getByRole('button', { name: 'Send reply' }).click();
    await inbox.getByRole('button', { name: 'Mark as resolved' }).click();
    await customerPage.reload();
    await mine.getByRole('button', { name: "Yes, it's solved" }).click();
    await expect(mine.getByText('Closed', { exact: true })).toBeVisible();
    await expect(mine.getByLabel('Your message')).toHaveCount(0);
  });
});
