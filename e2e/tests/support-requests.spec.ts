import { expect, test } from '@playwright/test';
import { createEvent, createSupportAgent, createUser, logIn } from './support.ts';

test.describe('support requests', () => {
  test('a customer over the ticket limit asks for a group booking, and support replies', async ({
    browser,
  }) => {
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
    await customerPage.getByLabel('Tickets').fill('25');
    await customerPage.getByLabel('Message').fill('Team outing, seats together please');
    await customerPage.getByRole('button', { name: 'Send request' }).click();
    const mine = customerPage.getByRole('list', { name: 'Your requests' });
    await expect(mine.getByText(`Group booking · ${event.name} · 25 tickets`)).toBeVisible();
    await expect(mine.getByText('Open', { exact: true })).toBeVisible();

    // Support finds it in the inbox, replies and resolves it.
    const agentPage = await (await browser.newContext()).newPage();
    await logIn(agentPage, agent.email, agent.password);
    await agentPage.getByRole('link', { name: 'Inbox' }).click();
    const request = agentPage
      .getByRole('list', { name: 'Open requests' })
      .getByRole('listitem')
      .filter({ hasText: customer.email });
    await expect(request.getByText(`Group booking · ${event.name} · 25 tickets`)).toBeVisible();
    await request.getByLabel(`Reply to ${customer.name}`).fill('Booked 25 seats together.');
    await request.getByRole('button', { name: 'Reply and resolve' }).click();
    await expect(
      agentPage.getByText(`Request resolved. ${customer.name} can see your reply.`),
    ).toBeVisible();

    // The customer sees the reply.
    await customerPage.reload();
    await expect(mine.getByText('Resolved', { exact: true })).toBeVisible();
    await expect(mine.getByText('Booked 25 seats together.')).toBeVisible();
  });
});
