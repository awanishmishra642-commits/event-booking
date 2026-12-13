import { expect, test } from '@playwright/test';
import { createUser, logIn, unique } from './support.ts';

test.describe('accounts and sessions', () => {
  test('a visitor signs up, stays logged in across reloads, and logs out', async ({ page }) => {
    const email = `new-${unique().toLowerCase()}@example.test`;

    // Visitors can browse events; signing up is one click away.
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible();
    await page.getByRole('link', { name: 'Sign up' }).click();
    await page.getByLabel('Name').fill('Riya Sharma');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill('e2e-user-pass-123');
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible();
    await expect(page.getByText('Hi Riya')).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible();

    await page.getByRole('button', { name: /account menu/i }).click();
    await page.getByRole('menuitem', { name: 'Log out' }).click();
    await expect(page.getByRole('link', { name: 'Log in' })).toBeVisible();

    // The session ended on the server too: a reload does not bring it back.
    await page.reload();
    await expect(page.getByRole('link', { name: 'Log in' })).toBeVisible();
    await page.goto('/bookings');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('after logging in, the user returns to the page they asked for', async ({ page }) => {
    const user = await createUser();

    await page.goto('/bookings');
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel('Email').fill(user.email);
    await page.getByLabel('Password').fill(user.password);
    await page.getByRole('button', { name: 'Log in' }).click();

    await expect(page).toHaveURL(/\/bookings$/);
    await expect(page.getByRole('heading', { name: 'My bookings' })).toBeVisible();
  });

  test('a wrong password is refused with a clear message', async ({ page }) => {
    const user = await createUser();

    await page.goto('/login');
    await page.getByLabel('Email').fill(user.email);
    await page.getByLabel('Password').fill('not-the-password');
    await page.getByRole('button', { name: 'Log in' }).click();

    await expect(page.getByRole('alert')).toHaveText('Invalid email or password');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('regular users cannot open the admin screens', async ({ page }) => {
    const user = await createUser();
    await logIn(page, user.email, user.password);

    await expect(page.getByRole('link', { name: 'Admin', exact: true })).toHaveCount(0);
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible();
  });
});
