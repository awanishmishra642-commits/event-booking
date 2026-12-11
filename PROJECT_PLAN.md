# Event Ticket Booking System — SDLC Project Plan

> Source: _TDD Kata: Event Ticket Booking System (Incubyte Assessment)_.
> This plan follows every SDLC phase, from planning to maintenance. Each phase has clear exit criteria, so the project stays scalable and production-grade, and so it stands out from typical submissions.

---

## 0. Executive Summary

| Item         | Decision                                                                                                                            |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| **Product**  | Full-stack event ticket booking platform (users browse, search and book; admins manage events and seats)                            |
| **Backend**  | Node.js + **TypeScript** + **Express**, layered/clean architecture with constructor-based dependency injection                      |
| **Database** | **PostgreSQL** + **Prisma** ORM (migrations, type-safe queries)                                                                     |
| **Auth**     | JWT (Bearer) + bcrypt/argon2 password hashing, role-based access (USER / ADMIN)                                                     |
| **Frontend** | **React + Vite + TypeScript + Tailwind CSS**, TanStack Query, React Router, React Hook Form + Zod                                   |
| **Testing**  | Vitest + Supertest (API), Testcontainers/Docker Postgres (integration), Vitest + React Testing Library + MSW (UI), Playwright (E2E) |
| **DevOps**   | Docker Compose (one-command local run), GitHub Actions CI, deploy API on Render/Railway + Neon Postgres, frontend on Vercel         |
| **Process**  | Strict TDD (Red → Green → Refactor commits), Conventional Commits, AI co-author trailers, `prompts/` folder                         |

**Why Express over NestJS?** NestJS gives you structure for free. Express + hand-built clean architecture _shows_ you understand SOLID, DI and layering, which is what the reviewers are grading. (NestJS is a valid alternative if you prefer speed.)

**What makes it stand out:** most submissions meet the CRUD spec. This one will also prove **correctness under concurrency** (no overbooking, shown by a test), **money safety** (integer minor units, price snapshot), **idempotent bookings**, **standardised errors**, **OpenAPI docs**, **one-command setup**, **CI with a published coverage report**, and a **polished, accessible UI**. Full list in §9.

---

## Phase 1 — Planning & Feasibility

### 1.1 Goals

1. Meet 100% of the functional requirements and business rules in the brief.
2. Show a visible TDD history (Red-Green-Refactor) in git.
3. Ship a deployed, live app (brownie points).
4. Be transparent about AI use (co-author trailers, README "My AI Usage", raw `prompts/` export).

### 1.2 Scope

- **In scope:** auth, event CRUD, search/filter, booking, cancel, add seats, My Bookings, admin UI, tests, docs, CI, deployment.
- **Stretch (only after the core is green):** QR-code e-tickets, admin analytics dashboard, refresh tokens, live seat counts (SSE), email confirmation.
- **Out of scope:** real payments, seat maps (assigned seating), multi-tenant organisers.

### 1.3 Timeline (≈ 7 working days)

| Day | Focus                                                                       | Exit criteria                                                    |
| --- | --------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| 1   | Repo setup, tooling, CI skeleton, DB schema, health check                   | `npm test` runs in CI; `docker compose up` starts Postgres + API |
| 2   | Auth (register/login/JWT/roles), TDD                                        | All auth tests green                                             |
| 3   | Events CRUD + unique code + search                                          | Event tests green, search covered                                |
| 4   | Booking + cancellation + add-seats (concurrency-safe)                       | Business-rule tests + race test green                            |
| 5   | Frontend: auth, event list, search/filter, booking modal                    | Core user flow works end to end                                  |
| 6   | Frontend: My Bookings, admin UI, responsive and a11y polish; Playwright E2E | E2E happy path green                                             |
| 7   | Deploy, README, screenshots, test report, `prompts/` export, final review   | Submission checklist (§10) complete                              |

### 1.4 Risk register

| Risk                                          | Impact                    | Mitigation                                                                     |
| --------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------ |
| Overbooking under concurrent requests         | High (core business rule) | Atomic conditional `UPDATE` in a transaction plus a dedicated concurrency test |
| Timezone bugs in "past event" checks          | Medium                    | Store `timestamptz` in UTC; inject a `Clock` interface so tests control "now"  |
| Float rounding in prices                      | Medium                    | Store money as integer minor units (paise/cents)                               |
| Missed AI co-author trailers or prompt export | **Rejection**             | Commit template plus a pre-submission checklist; export chats as you go        |
| Scope creep on stretch features               | Medium                    | Stretch work only after core is green and deployed                             |
| Repository reuse rule                         | **Rejection**             | Brand-new repo; first commit dated after the assessment was received           |

---

## Phase 2 — Requirements Analysis

### 2.1 Functional requirements

| ID    | Requirement                                                                                                                          | Endpoint / screen                                  |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| FR-1  | Register                                                                                                                             | `POST /api/auth/register`                          |
| FR-2  | Login, receive JWT                                                                                                                   | `POST /api/auth/login`                             |
| FR-3  | Create event (admin)                                                                                                                 | `POST /api/events`                                 |
| FR-4  | List upcoming events                                                                                                                 | `GET /api/events`                                  |
| FR-5  | Search by name, venue, category, date range, price range                                                                             | `GET /api/events/search`                           |
| FR-6  | Update event (admin)                                                                                                                 | `PUT /api/events/:id`                              |
| FR-7  | Delete event (admin)                                                                                                                 | `DELETE /api/events/:id`                           |
| FR-8  | Book N tickets                                                                                                                       | `POST /api/events/:id/book` `{ "tickets": 2 }`     |
| FR-9  | Add seats (admin)                                                                                                                    | `POST /api/events/:id/add-seats` `{ "seats": 50 }` |
| FR-10 | View my bookings                                                                                                                     | `GET /api/bookings/me`                             |
| FR-11 | Cancel my booking                                                                                                                    | `POST /api/bookings/:id/cancel`                    |
| FR-12 | SPA: login/register, dashboard, search/filter, Book button (disabled when sold out or started), My Bookings with Cancel, admin forms | React app                                          |

> All `/api/events*` and `/api/bookings*` routes are **protected**, per the brief, so even listing requires a logged-in user.

### 2.2 Business rules → acceptance criteria (these become test names)

| Rule                       | Acceptance criteria (Given / When / Then)                                                                                                                                  | HTTP      |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| **BR-1 Unique event code** | Given an event with code `ROCK24`, when an admin creates or updates another event with `ROCK24` (case-insensitive), then reject with `EVENT_CODE_TAKEN`                    | 409       |
| **BR-2 Ticket count**      | Tickets must be an integer ≥ 1 and ≤ seats available. Reject `0`, `-1`, `2.5`, `"2"`, `null`, missing, or more than available, and **seats available must stay unchanged** | 400 / 409 |
| **BR-3 No past events**    | Booking an event whose start time is ≤ now is rejected with `EVENT_ALREADY_STARTED`                                                                                        | 409       |
| **BR-4 Booking record**    | A successful booking stores user, event, tickets, `totalPrice = priceAtBooking × tickets`, `bookedAt`, `status = CONFIRMED`                                                | 201       |
| **BR-5 Cancellation**      | Only the owner (403 otherwise), only before the event starts (409), not twice (409). On success: status `CANCELLED`, seats restored                                        | 200       |
| **BR-6 Admin only**        | Non-admins get 403 on create, update, delete and add-seats                                                                                                                 | 403       |
| **BR-7 Auth**              | Missing or invalid token gets 401                                                                                                                                          | 401       |

### 2.3 Edge cases to decide up front (and document in the README)

| Question                                        | Recommended decision                                                                                                                                |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Can a user register as admin?                   | **No.** `role` is never accepted from the request body. Admin comes from a seed script or env-configured email.                                     |
| Price changes after booking?                    | Existing bookings keep `unitPriceAtBooking` (snapshot).                                                                                             |
| Delete an event that has confirmed bookings?    | **Soft delete** (`deletedAt`) and mark its bookings `CANCELLED`, so the audit trail survives. Alternative: reject with 409. Choose one and test it. |
| Update `seatsAvailable` to a negative number?   | Rejected with 400.                                                                                                                                  |
| Add seats: `0`, negative, or decimal?           | Rejected with 400.                                                                                                                                  |
| Same user books the same event twice?           | Allowed, as separate bookings.                                                                                                                      |
| Event code format                               | Trimmed, upper-cased, 3–20 chars of `[A-Z0-9-]`.                                                                                                    |
| Does the upcoming list include sold-out events? | Yes, shown with a "Sold out" badge and the Book button disabled.                                                                                    |
| Duplicate email on register                     | 409 `EMAIL_TAKEN`.                                                                                                                                  |

### 2.4 Non-functional requirements

| NFR                           | Target                                                                                                                       |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Correctness under concurrency | 0 overbooking with 100 parallel requests (proved by a test)                                                                  |
| Performance                   | p95 < 200 ms for list/search with 10k events (indexes, pagination)                                                           |
| Security                      | OWASP basics: hashed passwords, Helmet, CORS allow-list, rate limit on auth, input validation everywhere, no secrets in repo |
| Test coverage                 | Backend ≥ 90% lines/branches on services; frontend ≥ 80% on components and hooks                                             |
| Accessibility                 | WCAG 2.1 AA: keyboard navigable, labelled forms, colour contrast, focus rings                                                |
| Responsiveness                | 360 px mobile up to 1440 px desktop                                                                                          |
| Operability                   | `/health` endpoint, structured JSON logs, request IDs                                                                        |
| Developer experience          | `docker compose up` starts the whole stack; seeded demo data                                                                 |

---

## Phase 3 — System Design

### 3.1 Architecture (clean / layered)

```
┌──────────────── React SPA (Vite) ────────────────┐
│ pages → components → hooks (TanStack Query) → api client │
└──────────────────────┬───────────────────────────┘
                       │ HTTPS + JWT
┌──────────────────────▼───────────────────────────┐
│ Express API                                       │
│  routes → middleware (auth, role, validate, error)│
│        → controllers (HTTP only, thin)            │
│        → services (business rules, pure-ish)      │
│        → repositories (interfaces) ← Prisma impl   │
└──────────────────────┬───────────────────────────┘
                       │
                 PostgreSQL
```

**SOLID in practice**

- **S:** controllers handle HTTP, services hold rules, repositories handle persistence.
- **O/L:** services depend on `EventRepository` / `BookingRepository` **interfaces**. Prisma implementations and in-memory test fakes are interchangeable.
- **I:** small, focused interfaces (`PasswordHasher`, `TokenService`, `Clock`).
- **D:** a composition root (`container.ts`) wires concrete classes; nothing calls `new Prisma…` inside a service.

### 3.2 Repository structure (monorepo, npm workspaces)

```
event-booking/
├── apps/
│   ├── api/
│   │   ├── src/
│   │   │   ├── modules/
│   │   │   │   ├── auth/      (auth.routes.ts, auth.controller.ts, auth.service.ts, auth.schemas.ts)
│   │   │   │   ├── events/    (… + event.repository.ts, prisma-event.repository.ts)
│   │   │   │   └── bookings/
│   │   │   ├── shared/        (errors/, middleware/, clock.ts, money.ts, logger.ts)
│   │   │   ├── app.ts         (express app factory, used by tests)
│   │   │   ├── container.ts   (composition root)
│   │   │   └── server.ts
│   │   ├── prisma/ (schema.prisma, migrations/, seed.ts)
│   │   └── test/   (unit/, integration/, helpers/)
│   └── web/
│       ├── src/ (pages/, components/, features/{auth,events,bookings,admin}/, lib/api.ts, hooks/)
│       └── e2e/ (Playwright)
├── packages/
│   └── shared/     (Zod schemas + TS types shared by API and web: one source of truth)
├── prompts/        (raw AI chat exports — mandatory)
├── docs/           (screenshots/, test-report/, adr/)
├── docker-compose.yml
├── .github/workflows/ci.yml
└── README.md
```

### 3.3 Data model (Prisma)

```prisma
enum Role { USER ADMIN }
enum EventCategory { CONCERT CONFERENCE SPORTS THEATRE OTHER }
enum BookingStatus { CONFIRMED CANCELLED }

model User {
  id           String    @id @default(uuid())
  name         String
  email        String    @unique          // stored lower-cased
  passwordHash String
  role         Role      @default(USER)
  createdAt    DateTime  @default(now())
  bookings     Booking[]
}

model Event {
  id             String        @id @default(uuid())
  code           String        @unique   // upper-cased, BR-1
  name           String
  venue          String
  category       EventCategory
  startsAt       DateTime      @db.Timestamptz
  priceMinor     Int                      // ₹499.00 → 49900
  seatsAvailable Int                      // CHECK (seats_available >= 0) via migration
  deletedAt      DateTime?
  createdAt      DateTime      @default(now())
  updatedAt      DateTime      @updatedAt
  bookings       Booking[]
  @@index([startsAt])
  @@index([category, startsAt])
}

model Booking {
  id              String        @id @default(uuid())
  userId          String
  eventId         String
  tickets         Int
  unitPriceMinor  Int           // snapshot, BR-4
  totalPriceMinor Int
  status          BookingStatus @default(CONFIRMED)
  idempotencyKey  String?
  bookedAt        DateTime      @default(now())
  cancelledAt     DateTime?
  user  User  @relation(fields: [userId], references: [id])
  event Event @relation(fields: [eventId], references: [id])
  @@unique([userId, idempotencyKey])
  @@index([userId, bookedAt])
}
```

Add a raw SQL migration with `CHECK (seats_available >= 0)` and `CHECK (tickets >= 1)`: a database-level safety net behind the service rules.

### 3.4 The critical piece: concurrency-safe booking

The naive "read seats → check → write" approach **overbooks** under load. Do it atomically:

```sql
-- inside a single transaction
UPDATE "Event"
SET    seats_available = seats_available - $tickets
WHERE  id = $eventId
  AND  deleted_at IS NULL
  AND  starts_at > now()
  AND  seats_available >= $tickets
RETURNING price_minor;
-- 0 rows → work out why (not found / started / insufficient) and throw the matching error
-- 1 row  → INSERT booking with unitPriceMinor = price_minor
```

With Prisma: `prisma.$transaction(async tx => tx.event.updateMany({ where: {..., seatsAvailable: { gte: n }}, data: { seatsAvailable: { decrement: n }}}) …)`.
Cancellation follows the same pattern: `UPDATE booking SET status='CANCELLED' WHERE id=$id AND status='CONFIRMED'`, then increment seats in the same transaction. This makes "cannot cancel twice" race-proof too.

### 3.5 API contract

- **Docs:** OpenAPI 3 generated from the shared Zod schemas (`zod-to-openapi`), served with Swagger UI at `/api/docs`.
- **Pagination:** `?page=1&pageSize=20`, response `{ data, meta: { page, pageSize, total } }`.
- **Search params:** `q` (name), `venue`, `category`, `from`, `to` (ISO dates), `minPrice`, `maxPrice`, all validated by Zod. Mount `/search` **before** `/:id`.
- **Idempotency:** optional `Idempotency-Key` header on `POST /book`. A retry returns the original booking instead of booking twice.
- **Errors:** one consistent shape (RFC 7807-style):

```json
{
  "error": {
    "code": "INSUFFICIENT_SEATS",
    "message": "Only 3 seats left",
    "details": { "available": 3 }
  },
  "requestId": "…"
}
```

Error catalogue: `VALIDATION_ERROR` 400, `UNAUTHENTICATED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `EMAIL_TAKEN` / `EVENT_CODE_TAKEN` / `INSUFFICIENT_SEATS` / `EVENT_ALREADY_STARTED` / `BOOKING_ALREADY_CANCELLED` 409, `RATE_LIMITED` 429.

### 3.6 Security design

- bcrypt (cost 12) or argon2id; generic "invalid credentials" message on login (no user enumeration).
- JWT HS256, 1 h expiry, secret from env, payload `{ sub, role }`. Re-check the user exists on sensitive routes.
- `helmet`, CORS allow-list, `express-rate-limit` on `/auth/*`, JSON body size limit.
- Zod validation on every request body and query string; Prisma prevents SQL injection.
- Ownership check on cancel happens in the **service**, not just the UI.
- `.env.example` committed, `.env` git-ignored.

### 3.7 Frontend design

**Routes:** `/login`, `/register`, `/` (upcoming events + filters), `/events/:id`, `/bookings` (My Bookings), `/admin/events` (table + create/edit drawer + add-seats dialog).

**State:** TanStack Query handles server state (caching, refetch, optimistic seat decrement). An auth context holds the token and user. Protected and admin route guards.

**UX details that stand out**

- Event cards with category colour, date chip, price, "Only 5 left" urgency badge, sold-out and started states.
- Booking modal with a stepper (−/+) capped at seats available, live total price, confirmation toast.
- Filters synced to the URL query string, so searches are shareable and bookmarkable. Debounced search input.
- Skeleton loaders, empty states with illustrations, friendly error mapping from error codes.
- Cancel with a confirmation dialog. Cancelled bookings shown greyed out with a badge.
- Dark mode, fully keyboard-accessible, `aria-live` announcements for booking results.
- Mobile-first layout: filter drawer on small screens.

### 3.8 Architecture Decision Records

Keep short ADRs in `docs/adr/` (e.g. _001-express-over-nest_, _002-integer-money_, _003-atomic-booking_, _004-soft-delete-events_). Reviewers love seeing the reasoning, and they give you talking points for the interview.

**Phase 3 exit:** schema migrated, OpenAPI skeleton, ADRs written, wireframes sketched (Figma or paper).

---

## Phase 4 — Implementation (TDD-driven)

### 4.1 TDD workflow and commit discipline

For **every** behaviour:

1. `test: add failing test for booking more tickets than available` → **RED** (commit with the failing test)
2. `feat: reject bookings exceeding seats available` → **GREEN**
3. `refactor: extract seat availability guard` → **REFACTOR** (optional, when there is something to clean up)

Commit template (save as `.gitmessage` and run `git config commit.template .gitmessage`):

```
<type>(<scope>): <summary>

<what and why; mention how AI was used if it was>


Co-authored-by: Claude <noreply@anthropic.com>
```

> Exactly **two empty lines** before the `Co-authored-by` trailer, as the brief requires. Only add it to commits where AI actually helped, and be accurate about it.

### 4.2 Build order (backlog)

**Sprint 0: Foundation**

- [ ] Monorepo, TypeScript strict mode, ESLint + Prettier, Husky + lint-staged, commitlint
- [ ] Docker Compose (Postgres, plus a separate test DB), Prisma init, first migration
- [ ] `createApp()` factory, `/health` (first TDD test), error middleware, request-ID logger (pino)
- [ ] GitHub Actions: install → lint → typecheck → test → coverage artifact

**Sprint 1: Auth**

- [ ] register: validation → duplicate email → hashing → never returns `passwordHash`
- [ ] login: wrong email or password gives the same 401 → success returns JWT
- [ ] `requireAuth` and `requireRole('ADMIN')` middleware (401/403 tests)
- [ ] admin seed script

**Sprint 2: Events**

- [ ] create (admin) → validation → unique code (BR-1) → normalisation
- [ ] list upcoming (excludes past and deleted, sorted by `startsAt`, paginated)
- [ ] search: each filter alone and combined; invalid ranges give 400
- [ ] update (unique code on update too), delete (soft delete plus booking cascade)

**Sprint 3: Bookings (the core)**

- [ ] book happy path → total price snapshot (BR-4)
- [ ] ticket validation table test: `0, -1, 2.5, "2", null, > available` → seats unchanged (BR-2)
- [ ] past or started event (BR-3), using a fake `Clock`
- [ ] **concurrency test:** 10 seats, 50 parallel requests for 1 ticket → exactly 10 succeed, seats = 0
- [ ] add seats (admin, positive integer)
- [ ] my bookings (only my own, newest first, includes event summary)
- [ ] cancel: owner only (403), before start (409), not twice (409), seats restored (BR-5)
- [ ] idempotency key

**Sprint 4: Frontend**

- [ ] Vite + Tailwind + Router + Query setup, typed API client using the shared schemas
- [ ] auth pages and guards → events dashboard → filters → booking modal → My Bookings → admin
- [ ] component tests (RTL + MSW) for: Book button disabled states, ticket stepper bounds, cancel visibility

**Sprint 5: Quality and delivery**

- [ ] Playwright E2E: register → login → search → book → see in My Bookings → cancel; admin creates event
- [ ] Lighthouse/axe accessibility pass, responsive QA
- [ ] Deploy, README, screenshots, test report, `prompts/`

### 4.3 Coding standards

- Strict TypeScript, no `any`. Domain errors as classes (`InsufficientSeatsError extends DomainError`).
- Services are free of Express. Controllers are ≤ 15 lines.
- Comments explain **why**, not what. JSDoc on public service methods.
- Naming: `bookTickets`, `cancelBooking`, `isBookable(event, now)`.

---

## Phase 5 — Testing & Quality Assurance

### 5.1 Test pyramid

| Level       | Tool                                                                   | What                                                                            | Count (approx.) |
| ----------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------- | --------------- |
| Unit        | Vitest                                                                 | Services with in-memory fake repositories and a fake clock: every business rule | many (~60%)     |
| Integration | Vitest + Supertest + real Postgres (Testcontainers or compose test DB) | Full HTTP → DB per endpoint, auth/roles, constraints, **concurrency**           | ~30%            |
| Component   | Vitest + RTL + MSW                                                     | UI states and interactions                                                      | ~               |
| E2E         | Playwright                                                             | 2–3 critical journeys across the real stack                                     | few (~10%)      |

> In-memory fakes are only for **unit tests**. The running app always uses PostgreSQL, as the brief requires.

### 5.2 Test hygiene

- Each integration test gets a clean DB (truncate between tests). Factories/builders (`anEvent().startingIn('2h').withSeats(10).build()`).
- Table-driven tests for validation rules.
- Test names read like the spec: `it('rejects booking when tickets exceed seats available and leaves seats unchanged')`.

### 5.3 Test report (deliverable)

- `vitest run --coverage` → `docs/test-report/` (HTML plus a summary screenshot), and Vitest's HTML reporter for a readable pass/fail list.
- Playwright HTML report.
- Coverage badge in the README; CI uploads the reports as artifacts.

**Phase 5 exit:** all suites green in CI, coverage targets met, zero high-severity `npm audit` issues.

---

## Phase 6 — Deployment

| Piece    | Choice                                                                                                         |
| -------- | -------------------------------------------------------------------------------------------------------------- |
| Database | Neon or Supabase Postgres (free tier)                                                                          |
| API      | Render or Railway (Docker image), `prisma migrate deploy` on release                                           |
| Web      | Vercel (`VITE_API_URL` env)                                                                                    |
| CI/CD    | GitHub Actions: PR → lint/test; `main` → deploy hooks                                                          |
| Local    | `docker compose up --build` → web on :5173, API on :4000, Swagger at `/api/docs`, seeded admin and demo events |

Environment variables: `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CORS_ORIGIN`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (seed only).

Smoke-test the live URL after each deploy (health check plus one Playwright run against production, if time allows).

---

## Phase 7 — Maintenance, Operations & Scalability

### 7.1 Operability (build now, cheap)

- Structured logs (pino) with request IDs; `/health` (liveness) and `/ready` (DB ping).
- Graceful shutdown (close the server, then disconnect Prisma).
- Dependabot for dependency updates.

### 7.2 Scalability roadmap (design for it, don't over-build)

The design already supports horizontal scaling: the API is **stateless** (JWT), and seat integrity lives **in the database** (atomic updates), so you can run N API instances behind a load balancer with no change.

| Stage | Trigger                         | Change                                                                                                 |
| ----- | ------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 1     | More reads                      | Indexes (done), pagination (done), HTTP caching / ETags on event lists                                 |
| 2     | DB read load                    | Read replicas for list/search; Redis cache for hot events with invalidation on write                   |
| 3     | Search at scale                 | Postgres full-text search (`tsvector`) → OpenSearch/Meilisearch if needed                              |
| 4     | Flash sales (high-demand drops) | Seat **holds** with TTL (reserve → confirm), virtual waiting room, queue-based booking workers         |
| 5     | Side effects                    | Outbox pattern + queue (BullMQ) for emails, tickets and analytics                                      |
| 6     | Org growth                      | Split bookings into their own service only when team or traffic demands it (modules are already split) |

Mention this roadmap in the README and the interview: it shows senior thinking without bloating the kata.

---

## 8. AI Usage & Transparency Plan (mandatory, risk of rejection)

1. **Every AI-assisted commit** gets the `Co-authored-by:` trailer (after two blank lines).
2. **`prompts/` folder:** export **every** AI session used for this assessment, _raw and unedited_, **including this planning session**. Only redact credentials, personal info and local paths. If a tool can't export, paste the full conversation into a file named after the tool.
3. **README "My AI Usage" section:** which tools, how you used each (planning, boilerplate, test ideas, debugging), what you changed or rejected, and an honest reflection.
4. Be ready to explain every line in the interview. Never commit code you don't understand.

---

## 9. "Stand Out From the Crowd" Checklist

**Engineering depth**

- [ ] Concurrency-proof booking, with a test that fires parallel requests
- [ ] Idempotency-Key support on booking
- [ ] Money as integers plus a price snapshot
- [ ] Injectable `Clock`, so time-dependent rules are deterministic in tests
- [ ] DB `CHECK` constraints as defence in depth
- [ ] Consistent error codes, plus OpenAPI/Swagger docs
- [ ] Shared Zod schemas between frontend and backend (one source of truth)
- [ ] ADRs explaining key decisions

**Process**

- [ ] Clean Red-Green-Refactor history with Conventional Commits
- [ ] CI badges (build, coverage); Husky pre-commit hooks
- [ ] One-command Docker setup with seed data and demo credentials in the README

**Product and UX**

- [ ] URL-synced filters, debounced search, skeletons, empty states, toasts
- [ ] Ticket stepper with live total; "Only N left" urgency badges
- [ ] Dark mode, WCAG AA, mobile-first
- [ ] Stretch: QR-code e-ticket per booking, admin occupancy/revenue dashboard, live seat counts via SSE

---

## 10. Definition of Done & Submission Checklist

**Per feature:** tests written first and green · lint and typecheck clean · error cases covered · docs or OpenAPI updated · committed with a meaningful message (and co-author trailer if AI helped).

**Final submission**

- [ ] Fresh public repo (or `git bundle create <full-name>.bundle --all` + `git bundle verify`)
- [ ] README: overview, architecture, local setup (backend and frontend), env vars, demo credentials, screenshots, decisions/trade-offs, **My AI Usage**
- [ ] Test report in `docs/test-report/`
- [ ] `prompts/` with every raw AI session
- [ ] Live deployment link (brownie points)
- [ ] All endpoints manually verified against the brief, one by one
- [ ] No secrets committed; `.env.example` present
