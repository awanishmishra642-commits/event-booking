/**
 * Captures the README screenshots from the real app with realistic demo data.
 * Run with `npm run screenshots -w e2e`; writes docs/screenshots/*.png.
 */
import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { bookViaApi, createEvent, createUser, logIn, logInAsAdmin } from '../tests/support.ts';

const out = (name: string) =>
  fileURLToPath(new URL(`../../docs/screenshots/${name}.png`, import.meta.url));
const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

const DEMO = [
  {
    code: 'JAZZ-0109',
    name: 'Midnight Jazz at the Blue Room',
    venue: 'Blue Room, Mumbai',
    category: 'CONCERT',
    price: 49.5,
    seatsAvailable: 120,
    days: 9,
  },
  {
    code: 'MCFC-BFC',
    name: 'Mumbai City FC vs Bengaluru FC',
    venue: 'Mumbai Football Arena',
    category: 'SPORTS',
    price: 15,
    seatsAvailable: 4,
    days: 3,
  },
  {
    code: 'REACTCONF',
    name: 'ReactConf India',
    venue: 'NESCO Centre, Mumbai',
    category: 'CONFERENCE',
    price: 0,
    seatsAvailable: 800,
    days: 28,
  },
  {
    code: 'HAMLET-27',
    name: 'Hamlet — Prithvi Theatre Revival',
    venue: 'Prithvi Theatre',
    category: 'THEATRE',
    price: 32,
    seatsAvailable: 0,
    days: 15,
  },
  {
    code: 'FOLK-SUN',
    name: 'Indie Folk Sundays',
    venue: 'Bonobo, Bandra',
    category: 'CONCERT',
    price: 12.75,
    seatsAvailable: 60,
    days: 1,
  },
  {
    code: 'FOOD-FEST',
    name: 'Street Food Festival',
    venue: 'Jio World Garden',
    category: 'OTHER',
    price: 5,
    seatsAvailable: 2000,
    days: 38,
  },
];

/** `days` from now at 19:30 local time, so the screenshots show realistic start times. */
function evening(days: number) {
  const d = new Date(Date.now() + days * 86_400_000);
  d.setHours(19, 30, 0, 0);
  return d.toISOString();
}

const theme = (page: Page, value: 'light' | 'dark') =>
  page.addInitScript((t) => localStorage.setItem('stubly.theme', t), value);

test('capture README screenshots', async ({ browser }) => {
  test.setTimeout(120_000);
  const events = [];
  for (const { days, ...event } of DEMO)
    events.push(await createEvent({ ...event, startsAt: evening(days) }));
  const user = await createUser('Priya Sharma');
  await bookViaApi(user, events[0]!.id, 2);
  await bookViaApi(user, events[2]!.id, 1);

  const shoot = async (
    name: string,
    viewport: typeof DESKTOP,
    mode: 'light' | 'dark',
    go: (page: Page) => Promise<void>,
  ) => {
    const page = await (await browser.newContext({ viewport, deviceScaleFactor: 1 })).newPage();
    await theme(page, mode);
    await go(page);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: out(name) });
    await page.context().close();
  };

  await shoot('login', DESKTOP, 'light', async (page) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  });

  await shoot('events', DESKTOP, 'light', async (page) => {
    await logIn(page, user.email, user.password);
    await expect(page.getByRole('article')).toHaveCount(6);
  });

  await shoot('events-dark', DESKTOP, 'dark', async (page) => {
    await logIn(page, user.email, user.password);
    await expect(page.getByRole('article')).toHaveCount(6);
  });

  await shoot('booking', DESKTOP, 'light', async (page) => {
    await logIn(page, user.email, user.password);
    await page.getByRole('button', { name: `Book tickets for ${DEMO[1]!.name}` }).click();
    await page.getByRole('button', { name: 'Add a ticket' }).click();
  });

  await shoot('my-bookings', DESKTOP, 'light', async (page) => {
    await logIn(page, user.email, user.password);
    await page.goto('/bookings');
    await expect(page.getByRole('list', { name: 'Upcoming' })).toBeVisible();
  });

  await shoot('admin', DESKTOP, 'light', async (page) => {
    await logInAsAdmin(page);
    await page.goto('/admin');
    await expect(page.getByRole('table')).toBeVisible();
  });

  await shoot('phone', PHONE, 'light', async (page) => {
    await logIn(page, user.email, user.password);
    await expect(page.getByRole('article').first()).toBeVisible();
  });
});
