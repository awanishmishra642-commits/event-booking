import { expect, request, type APIRequestContext, type Page } from '@playwright/test';
import { API_URL, E2E } from '../env.ts';

/** Unique per call, so tests running in parallel never collide on emails or event codes. */
export const unique = () =>
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase();

export interface TestUser {
  name: string;
  email: string;
  password: string;
  token: string;
}

async function api(): Promise<APIRequestContext> {
  return request.newContext({ baseURL: API_URL });
}

/** Creates a user straight through the API (fast setup for tests that aren't about sign-up). */
export async function createUser(name = 'Test User'): Promise<TestUser> {
  const ctx = await api();
  const email = `user-${unique().toLowerCase()}@example.test`;
  const password = 'e2e-user-pass-123';
  const res = await ctx.post('/api/auth/register', { data: { name, email, password } });
  expect(res.status(), await res.text()).toBe(201);
  const { token } = await res.json();
  return { name, email, password, token };
}

export async function adminToken(): Promise<string> {
  const ctx = await api();
  const res = await ctx.post('/api/auth/login', {
    data: { email: E2E.admin.email, password: E2E.admin.password },
  });
  expect(res.status(), await res.text()).toBe(200);
  return (await res.json()).token;
}

export interface CreatedEvent {
  id: string;
  code: string;
  name: string;
  seatsAvailable: number;
  price: number;
}

/** An event starting in `daysAhead` days, created by the admin through the API. */
export async function createEvent(
  overrides: Partial<{
    code: string;
    startsAt: string;
    name: string;
    venue: string;
    category: string;
    price: number;
    seatsAvailable: number;
  }> = {},
  daysAhead = 30,
): Promise<CreatedEvent> {
  const ctx = await api();
  const code = `E2E-${unique()}`.slice(0, 20);
  const res = await ctx.post('/api/events', {
    headers: { authorization: `Bearer ${await adminToken()}` },
    data: {
      code,
      name: `Event ${code}`,
      venue: 'E2E Hall',
      category: 'CONCERT',
      startsAt: new Date(Date.now() + daysAhead * 86_400_000).toISOString(),
      price: 20,
      seatsAvailable: 50,
      ...overrides,
    },
  });
  expect(res.status(), await res.text()).toBe(201);
  return res.json();
}

export async function bookViaApi(user: TestUser, eventId: string, tickets: number) {
  const ctx = await api();
  return ctx.post(`/api/events/${eventId}/book`, {
    headers: { authorization: `Bearer ${user.token}` },
    data: { tickets },
  });
}

export async function getEvent(user: TestUser, eventId: string): Promise<CreatedEvent> {
  const ctx = await api();
  const res = await ctx.get(`/api/events/${eventId}`, {
    headers: { authorization: `Bearer ${user.token}` },
  });
  return res.json();
}

/** Looks up an event's id by its code (ids aren't shown in the UI). */
export async function findEventId(user: TestUser, code: string): Promise<string> {
  const ctx = await api();
  const res = await ctx.get('/api/events/search', {
    params: { q: code },
    headers: { authorization: `Bearer ${user.token}` },
  });
  const { data } = await res.json();
  expect(data, `no event with code ${code}`).toHaveLength(1);
  return data[0].id;
}

/** Logs in through the real login form. */
export async function logIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('button', { name: /account menu/i })).toBeVisible();
}

export const logInAsAdmin = (page: Page) => logIn(page, E2E.admin.email, E2E.admin.password);

/** A SUPPORT staff account, created by the admin through the API. */
export async function createSupportAgent(name = 'Sam Support'): Promise<TestUser> {
  const ctx = await api();
  const email = `support-${unique().toLowerCase()}@example.test`;
  const password = 'e2e-support-pass-123';
  const res = await ctx.post('/api/admin/staff', {
    headers: { authorization: `Bearer ${await adminToken()}` },
    data: { name, email, password },
  });
  expect(res.status(), await res.text()).toBe(201);
  const login = await ctx.post('/api/auth/login', { data: { email, password } });
  return { name, email, password, token: (await login.json()).token };
}
