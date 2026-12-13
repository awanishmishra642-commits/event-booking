# Stubly: Event Ticket Booking System

A full-stack ticket booking system built test-first for the Incubyte TDD kata. Users browse and search upcoming events, book seats (no overbooking, even under concurrent load) and cancel before the event starts. Admins create, edit, extend and delete events.

**Live demo:** https://stubly-production.up.railway.app

**Stack:** Node.js + TypeScript, Express 5, PostgreSQL + Prisma, server-side sessions in HttpOnly cookies, email through Resend · React 19 + Vite + Tailwind CSS · Vitest, Testing Library, MSW, Supertest, Playwright, axe-core.

**Quality at a glance:** 580 tests, all passing, nothing skipped · 94% line coverage on the API, 95% on the web app · every screen passes automated WCAG 2.1 AA checks in light and dark mode · the full history is Red → Green → Refactor commits. See the [test report](docs/TEST_REPORT.md).

![Events dashboard](docs/screenshots/events.png)

| Booking                                         | My bookings                                      | Admin                                |
| ----------------------------------------------- | ------------------------------------------------ | ------------------------------------ |
| ![Booking dialog](docs/screenshots/booking.png) | ![My bookings](docs/screenshots/my-bookings.png) | ![Admin](docs/screenshots/admin.png) |

| Dark mode                                      | Phone                                | Login                                |
| ---------------------------------------------- | ------------------------------------ | ------------------------------------ |
| ![Dark mode](docs/screenshots/events-dark.png) | ![Phone](docs/screenshots/phone.png) | ![Login](docs/screenshots/login.png) |

---

## Contents

- [Run it locally](#run-it-locally)
- [Deployment](#deployment)
- [Testing](#testing)
- [Architecture](#architecture)
- [API](#api)
- [Business rules and decisions](#business-rules-and-decisions)
- [How overbooking is prevented](#how-overbooking-is-prevented)
- [Security](#security)
- [Development workflow](#development-workflow)
- [My AI Usage](#my-ai-usage)

---

## Run it locally

**You need:** Node.js 22 or newer (developed on 26) and Docker (for PostgreSQL).

```bash
# 1. Install dependencies (npm workspaces: API, web app and E2E suite)
npm install

# 2. Configure the API: copy the example and set ADMIN_PASSWORD
cp .env.example apps/api/.env

# 3. Start PostgreSQL (dev database on :5432, test database on :5433)
npm run db:up

# 4. Create the schema and the admin account
npm run db:generate -w apps/api
npm run db:deploy -w apps/api
npm run db:seed -w apps/api

# 5. Run the API (:4000) and the web app (:5173), in two terminals
npm run dev:api
npm run dev:web
```

Open http://localhost:5173. Without `RESEND_API_KEY` no email is sent: the API logs each one, links included, so you can open the confirm and reset links from the terminal. Register a normal account from the sign-up page, or log in as the admin with the `ADMIN_EMAIL` / `ADMIN_PASSWORD` you set in `apps/api/.env`. The seed is idempotent: running it again leaves an existing admin alone.

### Environment variables (`apps/api/.env`)

| Variable                                                    | Purpose                                                                 | Default                          |
| ----------------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------- |
| `DATABASE_URL`                                              | PostgreSQL for the running app                                          | from `.env.example`              |
| `TEST_DATABASE_URL`                                         | PostgreSQL for integration tests (wiped by tests)                       | from `.env.example`              |
| `SESSION_TTL`                                               | How long a login lasts                                                  | `12h`                            |
| `SESSION_REMEMBER_TTL`                                      | How long it lasts when the user ticks "Remember me"                     | `30d`                            |
| `PORT`                                                      | API port                                                                | `4000`                           |
| `CORS_ORIGIN`                                               | Allowed web origins, comma-separated                                    | `http://localhost:5173`          |
| `AUTH_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_WINDOW_MINUTES`     | Login, register and password-reset attempts per IP per window           | `20` per `15` min                |
| `ACTION_RATE_LIMIT_MAX`, `ACTION_RATE_LIMIT_WINDOW_MINUTES` | Bookings, cancels and support messages per customer per window          | `30` per `10` min                |
| `SUPPORT_REQUEST_RATE_LIMIT_MAX`                            | New support requests per customer per hour                              | `5`                              |
| `RESEND_API_KEY`                                            | Sends email through Resend. Without it, emails are only logged          | not set                          |
| `MAIL_FROM`                                                 | Sender of the emails                                                    | `Stubly <onboarding@resend.dev>` |
| `APP_URL`                                                   | Public address of the web app, used in email links                      | first `CORS_ORIGIN`              |
| `REQUIRE_EMAIL_VERIFICATION`                                | Customers must confirm their email before booking or contacting support | on when `RESEND_API_KEY` is set  |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`               | The admin account the seed creates                                      | n/a                              |
| `WEB_DIST_DIR`                                              | Built web app folder; when set, the API serves it too (production)      | not set                          |

In development the web app proxies `/api` to the API, so the browser only ever talks to one origin.

---

## Deployment

Live at **https://stubly-production.up.railway.app**, hosted on Railway with Railway PostgreSQL.

One container serves the API and the built React app from the same origin, so there is no CORS setup. Railway builds the [`Dockerfile`](Dockerfile) automatically. On every start the container applies pending migrations, makes sure the admin account exists, then starts the server.

Production settings are Railway service variables: `DATABASE_URL` (a reference to the Postgres service), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `APP_URL` and, to send email, `RESEND_API_KEY` and `MAIL_FROM`. Secrets are set only on Railway, never committed. Railway restarts the app when `/health` reports the database down.

---

## Testing

| Command                                                       | What it runs                                                                         |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `npm test`                                                    | API unit + integration tests and web component tests                                 |
| `npm run test:coverage`                                       | The same, with coverage reports in `apps/*/coverage`                                 |
| `npm run test:e2e`                                            | Playwright: a real browser against the production build, the real API and PostgreSQL |
| `npm run test:report`                                         | Everything above, then writes [docs/TEST_REPORT.md](docs/TEST_REPORT.md)             |
| `npm run lint` · `npm run typecheck` · `npm run format:check` | Static checks (also run by the pre-commit hook and CI)                               |

Integration and E2E tests need the databases from `npm run db:up`. Locally the E2E suite uses the Microsoft Edge that ships with Windows; in CI it installs Chromium.

**The test pyramid**

- **API unit tests** cover services and validation against in-memory fakes, with an injectable clock so time rules are tested exactly (for example "an event starting this very second can't be booked").
- **Repository contract tests** run the _same_ suite against the in-memory fake and the PostgreSQL implementation. That proves the fake behaves like the real thing, including 30 concurrent bookings racing for 10 seats.
- **HTTP tests** (Supertest) cover every endpoint: status codes, the error shape, auth and roles.
- **Web tests** render the real route tree with Testing Library. The API is mocked at the network layer with MSW, so the real fetch client is exercised and any unmocked request fails the test.
- **End-to-end tests** (Playwright) cover sign-up, booking, cancellation, the admin journey and the phone layout. Two browsers grab the last seat at the same moment and exactly one gets it. axe-core scans every screen for WCAG 2.1 AA problems in both themes.

CI (GitHub Actions) runs lint, formatting, typecheck, all tests with coverage and the production build, then the E2E suite, and uploads the coverage and Playwright reports.

---

## Architecture

```
apps/
  api/                 Express API
    src/modules/       auth · users · events · bookings · health
      <module>/        *.routes.ts (HTTP) → *.service.ts (rules) → *.repository.ts (port)
                       prisma-*.repository.ts (PostgreSQL adapter)
    src/shared/        errors, validation, money, clock, logging, Prisma client
    prisma/            schema, migrations (with CHECK constraints), admin seed
    test/              unit, contract, HTTP and integration tests + fakes
  web/                 React SPA
    src/features/      auth · events · bookings · admin (pages, dialogs, hooks)
    src/components/    UI primitives (Button, Dialog, TextField, Toaster…)
    src/lib/           typed API client, formatting, shared types
e2e/                   Playwright suite, screenshot capture
docs/                  test report, screenshots
```

**Backend.** The API is layered and only depends inward. Routes validate input with Zod and call services. Services hold the business rules and depend on repository _interfaces_, with Prisma implementations wired in a single composition root (`container.ts`). `createApp(deps)` receives everything it needs, which is what makes the fast unit tests and the contract tests possible.

**Frontend.** Every route is behind guards: logged-in only, admin only, and guest only for login and register. TanStack Query handles server state and refreshes seat counts after every booking or cancellation. Forms use React Hook Form with Zod rules that mirror the API, and field errors from the server land on the matching inputs. The search filters live in the URL, so any search can be bookmarked or shared. Admin screens are lazy-loaded, and libraries ship in a separate cached chunk.

**Data.**

- Money is stored as integer minor units (cents), so there's no floating-point rounding.
- Deleting an event is a soft delete, which keeps an audit trail.
- PostgreSQL `CHECK` constraints (seats ≥ 0, tickets ≥ 1, price ≥ 0) are a last line of defence behind the application rules.

---

## API

Browsing events is public. Everything else needs a session: the web app uses the HttpOnly `stubly_session` cookie that login sets; API clients can send the `token` from the login response as `Authorization: Bearer <token>`. Cookie requests that change data must come from the app's own origin. Lists that grow take `page` and `pageSize` (at most 100) and answer `{data, meta: {page, pageSize, total, totalPages}}`.

| Method   | Path                                 | Who             | Notes                                                                                                                                             |
| -------- | ------------------------------------ | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST`   | `/api/auth/register`                 | anyone          | `{name, email, password}` → `201 {user, token}`. Always creates a `USER` and emails a confirmation link                                           |
| `POST`   | `/api/auth/login`                    | anyone          | `{email, password}` → `{user, token}`. Rate-limited                                                                                               |
| `POST`   | `/api/auth/logout`                   | user            | Ends the session on the server and clears the cookie                                                                                              |
| `GET`    | `/api/auth/me`                       | user            | The current user, with `emailVerified`                                                                                                            |
| `POST`   | `/api/auth/verify-email`             | anyone          | `{token}` from the emailed link (works once, for 24 hours) → `{user}`                                                                             |
| `POST`   | `/api/auth/resend-verification`      | user            | Emails a new confirmation link → `202`                                                                                                            |
| `POST`   | `/api/auth/forgot-password`          | anyone          | `{email}` → always `202`; emails a reset link if the account exists. Rate-limited                                                                 |
| `POST`   | `/api/auth/reset-password`           | anyone          | `{token, password}` → `204`. Works once, for 1 hour; logs the user out everywhere                                                                 |
| `GET`    | `/api/events`                        | anyone          | Upcoming events, soonest first, paginated                                                                                                         |
| `GET`    | `/api/events/search`                 | anyone          | `q`, `venue`, `category`, `from`, `to`, `minPrice`, `maxPrice`, `page`, `pageSize`                                                                |
| `GET`    | `/api/events/:id`                    | anyone          | One event                                                                                                                                         |
| `POST`   | `/api/events`                        | admin           | Create (code, name, venue, category, startsAt, price, seatsAvailable)                                                                             |
| `PUT`    | `/api/events/:id`                    | admin           | Partial update                                                                                                                                    |
| `DELETE` | `/api/events/:id`                    | admin           | Soft delete; its confirmed bookings are cancelled                                                                                                 |
| `POST`   | `/api/events/:id/add-seats`          | admin           | `{seats}` (a whole number ≥ 1)                                                                                                                    |
| `POST`   | `/api/events/:id/book`               | user            | `{tickets}`. Optional `Idempotency-Key` header for safe retries                                                                                   |
| `GET`    | `/api/bookings/me`                   | user            | The user's bookings with event details and `canCancel`, newest first, paged                                                                       |
| `POST`   | `/api/bookings/:id/cancel`           | owner           | Cancel a booking and release its seats                                                                                                            |
| `POST`   | `/api/support/requests`              | user            | `{kind: BULK_BOOKING, eventId, tickets > 10, contactEmail?, message}` or `{kind: GENERAL, message}`                                               |
| `GET`    | `/api/support/requests/mine`         | user            | The user's requests, newest first, each with its conversation, paged                                                                              |
| `GET`    | `/api/support/requests`              | staff           | Support inbox (`SUPPORT` or `ADMIN`), oldest first, paged; `?status=OPEN\|RESOLVED\|CLOSED`                                                       |
| `POST`   | `/api/support/requests/:id/messages` | author or staff | `{body}`: write in the conversation (the customer while it is open)                                                                               |
| `POST`   | `/api/support/requests/:id/resolve`  | staff           | Mark as resolved; the customer is then asked if it helped                                                                                         |
| `POST`   | `/api/support/requests/:id/feedback` | author          | `{resolved, message?}`: yes closes it, no reopens it                                                                                              |
| `POST`   | `/api/support/requests/:id/book`     | staff           | `{tickets?, email?}`: book a group request once (no per-person limit); defaults to the tickets asked for, on `contactEmail` or else the requester |
| `POST`   | `/api/admin/staff`                   | admin           | Create a `SUPPORT` account; `GET` lists admins and support staff                                                                                  |
| `DELETE` | `/api/admin/staff/:id`               | admin           | Take someone off the support team: back to a customer account, logged out everywhere                                                              |
| `GET`    | `/health`                            | anyone          | `200` when the database answers, else `503`                                                                                                       |

**Errors** always have the same shape, and each `code` maps to exactly one HTTP status:

```json
{
  "error": {
    "code": "INSUFFICIENT_SEATS",
    "message": "Only 5 seats left",
    "details": { "available": 5, "requested": 6 }
  },
  "requestId": "6f1c…"
}
```

`VALIDATION_ERROR`, `INVALID_TOKEN` 400 (with `details.fields[]` for validation) · `UNAUTHENTICATED` 401 · `FORBIDDEN`, `EMAIL_NOT_VERIFIED` 403 · `NOT_FOUND` 404 · `EMAIL_TAKEN`, `EVENT_CODE_TAKEN`, `INSUFFICIENT_SEATS`, `TICKET_LIMIT_REACHED`, `EVENT_ALREADY_STARTED`, `BOOKING_ALREADY_CANCELLED`, `SUPPORT_REQUEST_STATE` 409 · `IDEMPOTENCY_KEY_REUSED` 422 · `RATE_LIMITED` 429 · `INTERNAL_ERROR` 500. Every response carries an `X-Request-Id` that also appears in the logs.

---

## Business rules and decisions

| Rule from the brief                                                                    | How it's enforced                                                                                                                                                     |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **BR-1** Event codes are unique                                                        | Unique index plus a friendly `409 EVENT_CODE_TAKEN`. Codes are trimmed and upper-cased (3–20 of `A-Z 0-9 -`). A deleted event's code stays reserved                   |
| **BR-2** Tickets are a whole number from 1 to the seats left; seats unchanged on error | Validated in the browser and the API, and enforced atomically in the database (below)                                                                                 |
| **BR-3** No booking for events that have started                                       | Checked inside the same atomic update. An event starting this very second counts as started                                                                           |
| **BR-4** Bookings keep a price snapshot                                                | Each booking stores the unit price and total at booking time; later price changes don't affect it                                                                     |
| **BR-5** Only the owner cancels, only before the start, never twice                    | `404` (someone else's booking looks missing), `409 EVENT_ALREADY_STARTED`, `409 BOOKING_ALREADY_CANCELLED`. Seats are returned exactly once, even if two cancels race |

**Edge cases decided up front**

- Nobody can register as an admin: `role` in the request body is ignored. The admin comes from the seed.
- Deleting an event with bookings is allowed. It's a soft delete, and the bookings show as cancelled in My bookings, so customers can see what happened.
- The same user may book the same event more than once; each booking is separate.
- Sold-out events stay in the list with a disabled "Sold out" button. Past events never appear.
- Adding 0, negative or fractional seats, and setting negative seats or prices, are all rejected with `400`.
- Times are stored and sent in UTC (ISO 8601) and displayed in the user's timezone.

---

## How overbooking is prevented

Reading "seats available", checking it, then writing it back is a race: two requests can both see 1 seat left. Instead, booking does a single guarded update inside a transaction (simplified):

```sql
UPDATE events SET seats_available = seats_available - :tickets
WHERE id = :id AND deleted_at IS NULL AND starts_at > now() AND seats_available >= :tickets
```

If it updates no row, nothing was booked, and the service works out why: not found, started, or not enough seats. The database's row lock serialises competing bookings. A `CHECK (seats_available >= 0)` constraint makes overbooking impossible even if the application logic were wrong. I confirmed this by deliberately removing the guard: the concurrency tests failed and the constraint rejected the oversell.

Cancelling and deleting lock the event row first as well, so all three operations take locks in the same order and can't deadlock.

Verified at every level:

- contract tests on PostgreSQL;
- a smoke test firing 40 simultaneous HTTP requests at 10 seats (exactly 10 succeeded);
- an E2E test with two browsers taking the last seat at the same moment.

**Safe retries.** The booking endpoint accepts an `Idempotency-Key` header. Retrying with the same key returns the original booking (`200`, `Idempotent-Replayed: true`) instead of booking twice. The web app sends one key per booking attempt and reuses it when a retry might duplicate, such as after a dropped connection.

---

## Security

- Passwords are hashed with bcrypt. Login takes the same time whether or not the email exists, so it doesn't reveal which emails are registered.
- Sessions live on the server: the browser holds a random token in an HttpOnly, SameSite=Lax cookie (Secure in production) that scripts cannot read, and the database stores only its SHA-256. Logging out, resetting a password or losing the support role ends sessions at once; the role is read from the database on every request.
- Cookie requests that change data must carry the app's own `Origin`, so other sites cannot act for a logged-in user.
- Customers confirm their email before booking or contacting support (when email is set up). Reset and confirm links are random, single use, short-lived and stored hashed; "forgot password" answers the same for every address.
- Roles are checked on the server for every admin endpoint; the UI only hides what a user can't use.
- Login, register and password reset are rate-limited per IP; bookings, cancels, support messages and new support requests per customer, so one account cannot hoard seats or flood support. Helmet sets security headers, CORS is restricted to the configured origins, and JSON bodies are limited to 100 kB.
- All input is validated with Zod. Malformed ids return `404` instead of reaching the database.
- Secrets live in `apps/api/.env`, which is git-ignored. Only `.env.example` is committed.

---

## Development workflow

- **TDD throughout.** Each feature landed as a `test(...)` commit that fails, followed by the `feat(...)` commit that makes it pass, with `refactor(...)` commits where needed. `git log --oneline` reads as a sequence of Red → Green → Refactor steps.
- **Conventional Commits**, checked by commitlint. A Husky pre-commit hook runs ESLint and Prettier on staged files.
- **Bugs found by tests and checks are written up in the commit that fixes them.** Examples:
  - a race in the dashboard filters that silently dropped a filter;
  - colour contrast below WCAG AA, found by the axe scans;
  - a phone layout that pushed the account menu off screen, found by checking in a real browser.
- The full SDLC plan written before any code is in [PROJECT_PLAN.md](PROJECT_PLAN.md).

---

## My AI Usage

### Tools

- **Claude Code** (Anthropic's coding agent, model Claude Opus 5.5), used in the Claude desktop app for the whole project, from planning through the final docs.

### How I used it

- **Planning.** I gave it the assessment brief and asked for an SDLC plan. It produced [PROJECT_PLAN.md](PROJECT_PLAN.md): requirements, business rules as acceptance criteria, edge-case decisions, architecture, the concurrency design and the sprint backlog. We then worked through it sprint by sprint.
- **Test-first implementation.** For each feature, it wrote the failing tests first, ran them to confirm they failed for the right reason, committed them, then wrote the code to make them pass. I reviewed each step before moving on.
- **Environment setup.** It installed and configured the toolchain: Node, Git, Docker, PostgreSQL, ESLint, Prettier, Husky, commitlint and CI. It asked before installing anything.
- **Debugging and verification.** It ran the app against the real database and in a real browser, and wrote smoke tests (for example 40 simultaneous booking requests for 10 seats). Problems that turned up are fixed and described in their commits.

### Where AI help mattered, and where I steered

- **Bugs the AI-written tests caught in AI-written code.** These are why the tests were written first:
  - a filter race in the dashboard;
  - WCAG contrast failures in the colour palette;
  - a phone layout that hid the account menu.
- **Mistakes it made, and how they were caught:**
  - an over-optimistic contrast comment ("4.6:1") measured against white instead of the real background;
  - test data that mangled a non-ASCII character through the shell;
  - a fix-up script that renamed the wrong demo event during the browser check.

  Each was caught by a test, a check or a visual review, not shipped.

- **Decisions I made:**
  - running PostgreSQL in Docker;
  - the project's location (the working name "Stubly" was the AI's suggestion);
  - when to move from sprint to sprint;
  - keeping real credentials out of the AI session entirely (the AI used throwaway test accounts and never saw or typed the real admin password).

### Transparency

- Every commit where AI helped ends with a `Co-authored-by: Claude Opus 5.5 <noreply@anthropic.com>` trailer.
- The raw, unedited AI session exports are in [`prompts/`](prompts/).

### Reflection

> _To be written by me, in my own words: what worked well, what I would do differently, and what I learned about working with an AI agent under TDD._
