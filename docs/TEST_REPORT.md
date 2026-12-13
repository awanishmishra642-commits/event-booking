# Test report

Generated 2026-12-13 13:46 UTC by `npm run test:report` (Node v26.15.0, win32). Regenerate it any time; every number below comes from the test runners' own JSON output.

**✅ 580 of 580 tests passed.** Nothing is skipped.

## Summary

| Suite | What it runs against | Files | Tests | Passed | Failed | Time |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| ✅ API | services with in-memory fakes; repositories and HTTP routes on real PostgreSQL | 39 | 458 | 458 | 0 | 14 s |
| ✅ Web | React components in jsdom, API mocked at the network layer (MSW) | 12 | 101 | 101 | 0 | 15 s |
| ✅ End-to-end | real browser → production web build → real API → real PostgreSQL | 6 | 21 | 21 | 0 | 72 s |

## Coverage

| App | Lines | Statements | Branches | Functions |
| --- | ---: | ---: | ---: | ---: |
| API | 94.3% | 92.8% | 88.2% | 94.1% |
| Web | 94.6% | 93.3% | 86.3% | 92.1% |

HTML coverage reports: `apps/api/coverage/index.html` and `apps/web/coverage/index.html`. Playwright report: `npm run report -w e2e`.

## Business rules → tests

Each rule from the brief and the tests that check it: tests tagged `(BR-n)` in their name, plus tests whose names match the rule. The list is built from the test results, so it cannot drift from the code.

### BR-1: Event codes are unique

11 tests, 11 passing.

- ✅ *API*: PostgreSQL PrismaEventRepository (EventRepository contract) create / findById / findByCode rejects a duplicate code with EVENT_CODE_TAKEN
- ✅ *API*: PostgreSQL PrismaEventRepository (EventRepository contract) update rejects taking another event's code with EVENT_CODE_TAKEN
- ✅ *API*: PostgreSQL PrismaEventRepository (EventRepository contract) softDelete hides the event from findById and search but keeps its code reserved
- ✅ *API*: Event routes POST /api/events (admin only) responds 409 EVENT_CODE_TAKEN for a duplicate code in any case (BR-1)
- ✅ *API*: Event routes PUT /api/events/:id (admin only) responds 409 when taking another event's code (BR-1)
- ✅ *API*: EventService create rejects a duplicate code with EVENT_CODE_TAKEN naming the code (BR-1)
- ✅ *API*: EventService update rejects another event's code with EVENT_CODE_TAKEN (BR-1)
- ✅ *API*: InMemoryEventRepository (EventRepository contract) create / findById / findByCode rejects a duplicate code with EVENT_CODE_TAKEN
- ✅ *API*: InMemoryEventRepository (EventRepository contract) update rejects taking another event's code with EVENT_CODE_TAKEN
- ✅ *API*: InMemoryEventRepository (EventRepository contract) softDelete hides the event from findById and search but keeps its code reserved
- ✅ *End-to-end*: admin manages events › rejects a duplicate event code on the code field

### BR-2: Ticket count is a whole number ≥ 1 and ≤ available seats; seats unchanged on error

38 tests, 38 passing.

- ✅ *API*: PostgreSQL PrismaBookingRepository (BookingRepository contract) book can sell the very last seats
- ✅ *API*: PostgreSQL PrismaBookingRepository (BookingRepository contract) book refuses more tickets than are available and leaves seats unchanged (BR-2)
- ✅ *API*: PostgreSQL PrismaBookingRepository (BookingRepository contract) concurrency (no overbooking) sells exactly the available seats when 30 requests race for 10 seats
- ✅ *API*: PostgreSQL PrismaBookingRepository (BookingRepository contract) concurrency (no overbooking) never sells more than the stock with mixed ticket counts
- ✅ *API*: loadConfig rejects a rate limit that is not a positive whole number
- ✅ *API*: Booking routes POST /api/events/:id/book responds 400 for tickets=0 and leaves seats unchanged (BR-2)
- ✅ *API*: Booking routes POST /api/events/:id/book responds 400 for tickets=-1 and leaves seats unchanged (BR-2)
- ✅ *API*: Booking routes POST /api/events/:id/book responds 400 for tickets=1.5 and leaves seats unchanged (BR-2)
- ✅ *API*: Booking routes POST /api/events/:id/book responds 400 for tickets="2" and leaves seats unchanged (BR-2)
- ✅ *API*: Booking routes POST /api/events/:id/book responds 400 for tickets=null and leaves seats unchanged (BR-2)
- ✅ *API*: Booking routes POST /api/events/:id/book responds 409 INSUFFICIENT_SEATS for more than available, seats unchanged (BR-2)
- ✅ *API*: bookTicketsSchema (BR-2: whole number, at least 1) accepts 1 tickets
- …and 26 more

### BR-3: Past (started) events cannot be booked

6 tests, 6 passing.

- ✅ *API*: PostgreSQL PrismaBookingRepository (BookingRepository contract) book refuses an event that is already started (BR-3)
- ✅ *API*: PostgreSQL PrismaBookingRepository (BookingRepository contract) book refuses an event that is starting exactly now (BR-3)
- ✅ *API*: Booking routes POST /api/events/:id/book responds 409 EVENT_ALREADY_STARTED once the event has started (BR-3)
- ✅ *API*: BookingService book refuses an event that has started (BR-3)
- ✅ *API*: InMemoryBookingRepository (BookingRepository contract) book refuses an event that is already started (BR-3)
- ✅ *API*: InMemoryBookingRepository (BookingRepository contract) book refuses an event that is starting exactly now (BR-3)

### BR-4: A booking keeps user, event, tickets, unit price, total, time and status

4 tests, 4 passing.

- ✅ *API*: PostgreSQL PrismaBookingRepository (BookingRepository contract) book takes the seats and stores the booking with a price snapshot (BR-4)
- ✅ *API*: PostgreSQL PrismaBookingRepository (BookingRepository contract) book keeps the booked price when the event price changes later (BR-4)
- ✅ *API*: InMemoryBookingRepository (BookingRepository contract) book takes the seats and stores the booking with a price snapshot (BR-4)
- ✅ *API*: InMemoryBookingRepository (BookingRepository contract) book keeps the booked price when the event price changes later (BR-4)

### BR-5: Only the owner cancels, only before the event starts, never twice

31 tests, 31 passing.

- ✅ *API*: PostgreSQL PrismaBookingRepository (BookingRepository contract) ticket limit per person per event does not count cancelled bookings or other people
- ✅ *API*: PostgreSQL PrismaBookingRepository (BookingRepository contract) cancel (BR-5) marks the booking cancelled and returns its seats
- ✅ *API*: PostgreSQL PrismaBookingRepository (BookingRepository contract) cancel (BR-5) cannot cancel twice, and seats come back only once
- ✅ *API*: PostgreSQL PrismaBookingRepository (BookingRepository contract) cancel (BR-5) returns seats once even when two cancels race
- ✅ *API*: PostgreSQL PrismaBookingRepository (BookingRepository contract) cancel (BR-5) cannot cancel once the event has started
- ✅ *API*: PostgreSQL PrismaBookingRepository (BookingRepository contract) cancel (BR-5) reports unknown bookings
- ✅ *API*: Booking routes authentication post /api/bookings/00000000-0000-0000-0000-000000000000/cancel responds 401 without a token
- ✅ *API*: Booking routes GET /api/bookings/me lists only the caller's bookings with the event and canCancel
- ✅ *API*: Booking routes POST /api/bookings/:id/cancel (BR-5) cancels your own booking and returns the seats
- ✅ *API*: Booking routes POST /api/bookings/:id/cancel (BR-5) responds 404 for someone else's booking, the same as for a missing one
- ✅ *API*: Booking routes POST /api/bookings/:id/cancel (BR-5) responds 409 when cancelling twice
- ✅ *API*: Booking routes POST /api/bookings/:id/cancel (BR-5) responds 409 after the event has started
- …and 19 more

## End-to-end scenarios

| Scenario | Project | Result |
| --- | --- | --- |
| accessibility, light theme › login and register pages | desktop | ✅ passed |
| accessibility, light theme › events, booking dialog and My bookings | desktop | ✅ passed |
| accessibility, light theme › admin screens | desktop | ✅ passed |
| accessibility, light theme › support page and inbox | desktop | ✅ passed |
| accessibility, dark theme › login and register pages | desktop | ✅ passed |
| accessibility, dark theme › events, booking dialog and My bookings | desktop | ✅ passed |
| accessibility, dark theme › admin screens | desktop | ✅ passed |
| accessibility, dark theme › support page and inbox | desktop | ✅ passed |
| admin manages events › creates an event in the form, and customers can find and book it | desktop | ✅ passed |
| admin manages events › rejects a duplicate event code on the code field | desktop | ✅ passed |
| admin manages events › edits, adds seats and deletes; deleting cancels customers’ bookings | desktop | ✅ passed |
| admin manages support staff › adds a support agent, who can then log in and open the inbox | desktop | ✅ passed |
| accounts and sessions › a visitor signs up, stays logged in across reloads, and logs out | desktop | ✅ passed |
| accounts and sessions › after logging in, the user returns to the page they asked for | desktop | ✅ passed |
| accounts and sessions › a wrong password is refused with a clear message | desktop | ✅ passed |
| accounts and sessions › regular users cannot open the admin screens | desktop | ✅ passed |
| booking tickets › book, see it in My bookings, cancel, and the seats come back | desktop | ✅ passed |
| booking tickets › explains when someone else takes the seats first, without overbooking | desktop | ✅ passed |
| booking tickets › two people grabbing the last seat at the same moment: exactly one gets it | desktop | ✅ passed |
| support requests › a group booking: chat, support books it, adjusted, on the account, resolve, reopen, close | desktop | ✅ passed |
| on a phone: bottom tab bar, and booking works in the bottom sheet | mobile | ✅ passed |

## Every test

<details><summary>Show all tests, grouped by suite and file</summary>

### API

**`apps/api/test/integration/prisma-booking.repository.test.ts`**

- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) book takes the seats and stores the booking with a price snapshot (BR-4)
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) book can sell the very last seats
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) book refuses more tickets than are available and leaves seats unchanged (BR-2)
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) book refuses an event that is already started (BR-3)
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) book refuses an event that is starting exactly now (BR-3)
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) book refuses unknown and deleted events
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) book keeps the booked price when the event price changes later (BR-4)
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) concurrency (no overbooking) sells exactly the available seats when 30 requests race for 10 seats
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) concurrency (no overbooking) never sells more than the stock with mixed ticket counts
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) booking for a support request links the booking to the request in the same step
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) booking for a support request books a request once when staff race, even for different accounts
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) ticket limit per person per event counts everything the person already holds for the event
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) ticket limit per person per event does not count cancelled bookings or other people
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) ticket limit per person per event holds under concurrency: one person racing 5 bookings of 3 gets at most 10
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) ticket limit per person per event applies no limit when none is given (staff booking for a customer)
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) ticket limit per person per event records who made a booking on a customer’s behalf
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) idempotency replays the original booking for a repeated key and takes seats once
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) idempotency creates one booking when the same key is sent concurrently
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) idempotency scopes keys per user
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) idempotency refuses to reuse a key for a different booking
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) listForUser returns only the user's bookings, newest first, with an event summary
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) listForUser is empty for a user without bookings
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) listForUser pages a user's bookings, newest first, and counts them
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) cancel (BR-5) marks the booking cancelled and returns its seats
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) cancel (BR-5) cannot cancel twice, and seats come back only once
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) cancel (BR-5) returns seats once even when two cancels race
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) cancel (BR-5) cannot cancel once the event has started
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) cancel (BR-5) reports unknown bookings
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) interaction with events deleting an event cancels its confirmed bookings only
- ✅ PostgreSQL PrismaBookingRepository (BookingRepository contract) interaction with events addSeats increases stock for live events only

**`apps/api/test/integration/prisma-email-token.repository.test.ts`**

- ✅ PostgreSQL PrismaEmailTokenRepository (EmailTokenRepository contract) consumes a token once, for its purpose only, returning its user
- ✅ PostgreSQL PrismaEmailTokenRepository (EmailTokenRepository contract) does not consume unknown or expired tokens
- ✅ PostgreSQL PrismaEmailTokenRepository (EmailTokenRepository contract) hands a token to exactly one of several racing requests

**`apps/api/test/integration/prisma-event.repository.test.ts`**

- ✅ PostgreSQL PrismaEventRepository (EventRepository contract) create / findById / findByCode stores an event and returns it with id and timestamps
- ✅ PostgreSQL PrismaEventRepository (EventRepository contract) create / findById / findByCode returns null for unknown ids and codes
- ✅ PostgreSQL PrismaEventRepository (EventRepository contract) create / findById / findByCode rejects a duplicate code with EVENT_CODE_TAKEN
- ✅ PostgreSQL PrismaEventRepository (EventRepository contract) update applies a partial patch and returns the updated event
- ✅ PostgreSQL PrismaEventRepository (EventRepository contract) update rejects taking another event's code with EVENT_CODE_TAKEN
- ✅ PostgreSQL PrismaEventRepository (EventRepository contract) update returns null for an unknown id
- ✅ PostgreSQL PrismaEventRepository (EventRepository contract) softDelete hides the event from findById and search but keeps its code reserved
- ✅ PostgreSQL PrismaEventRepository (EventRepository contract) softDelete returns false for an unknown or already deleted event, and update ignores it
- ✅ PostgreSQL PrismaEventRepository (EventRepository contract) search returns only upcoming events, soonest first, with the total
- ✅ PostgreSQL PrismaEventRepository (EventRepository contract) search matches q against the name, case-insensitively
- ✅ PostgreSQL PrismaEventRepository (EventRepository contract) search matches venue as a case-insensitive substring
- ✅ PostgreSQL PrismaEventRepository (EventRepository contract) search filters by exact category
- ✅ PostgreSQL PrismaEventRepository (EventRepository contract) search filters by an inclusive date range
- ✅ PostgreSQL PrismaEventRepository (EventRepository contract) search never returns past events, even when "from" is in the past
- ✅ PostgreSQL PrismaEventRepository (EventRepository contract) search filters by an inclusive price range in minor units
- ✅ PostgreSQL PrismaEventRepository (EventRepository contract) search combines filters with AND
- ✅ PostgreSQL PrismaEventRepository (EventRepository contract) search pages with skip/take while total counts every match
- ✅ PostgreSQL PrismaEventRepository (EventRepository contract) search treats q as plain text, not a pattern

**`apps/api/test/integration/prisma-session.repository.test.ts`**

- ✅ PostgreSQL PrismaSessionRepository (SessionRepository contract) finds an active session with its user's current role
- ✅ PostgreSQL PrismaSessionRepository (SessionRepository contract) does not find unknown or expired sessions
- ✅ PostgreSQL PrismaSessionRepository (SessionRepository contract) revokes one session, or all of a user's sessions, leaving others alone

**`apps/api/test/integration/prisma-support.repository.test.ts`**

- ✅ PostgreSQL PrismaSupportRequestRepository (SupportRequestRepository contract) changes status only from the expected statuses, once, even when racing
- ✅ PostgreSQL PrismaSupportRequestRepository (SupportRequestRepository contract) stores a request and lists it for its author, newest first, with the event
- ✅ PostgreSQL PrismaSupportRequestRepository (SupportRequestRepository contract) lists by status for staff, oldest first, with who asked
- ✅ PostgreSQL PrismaSupportRequestRepository (SupportRequestRepository contract) pages the inbox and a customer's requests, and counts them
- ✅ PostgreSQL PrismaSupportRequestRepository (SupportRequestRepository contract) keeps the conversation in order, with who wrote each message
- ✅ PostgreSQL PrismaSupportRequestRepository (SupportRequestRepository contract) updates status, handler and the booking made, and reports unknown ids

**`apps/api/test/integration/prisma-user.repository.test.ts`**

- ✅ PrismaUserRepository (PostgreSQL) creates a user and finds it by email and by id
- ✅ PrismaUserRepository (PostgreSQL) returns null for unknown users
- ✅ PrismaUserRepository (PostgreSQL) maps the unique-email violation to EMAIL_TAKEN (race-safe duplicate check)
- ✅ PrismaUserRepository (PostgreSQL) stores ADMIN users created by the seed
- ✅ PrismaUserRepository (PostgreSQL) lists users with given roles, by name (the staff list)

**`apps/api/test/app.test.ts`**

- ✅ HTTP app GET /health responds 200 with status ok
- ✅ HTTP app GET /health responds 503 when the database does not answer, so the platform can react
- ✅ HTTP app unknown routes responds 404 with the standard error shape
- ✅ HTTP app malformed JSON body responds 400 VALIDATION_ERROR instead of crashing
- ✅ HTTP app request id generates an x-request-id when the client sends none
- ✅ HTTP app request id echoes the client x-request-id so logs can be correlated
- ✅ HTTP app request id uses the same id in error bodies as in the header
- ✅ HTTP app security headers hides the framework and sets helmet defaults

**`apps/api/test/config.test.ts`**

- ✅ loadConfig parses a minimal valid environment and fills in defaults
- ✅ loadConfig lets the login/register rate limit be tuned per environment
- ✅ loadConfig lets the per-customer action limits be tuned
- ✅ loadConfig rejects a rate limit that is not a positive whole number
- ✅ loadConfig coerces numeric settings from strings
- ✅ loadConfig splits a comma-separated CORS_ORIGIN into a trimmed list
- ✅ loadConfig fails fast when DATABASE_URL is missing, naming the bad variable
- ✅ loadConfig fails fast when PORT is not a number, naming the bad variable
- ✅ loadConfig fails fast when PORT is out of range, naming the bad variable
- ✅ loadConfig fails fast when SESSION_TTL has no unit, naming the bad variable
- ✅ loadConfig fails fast when NODE_ENV is unknown, naming the bad variable
- ✅ loadConfig marks session cookies Secure in production (HTTPS only)
- ✅ loadConfig turns on email (and requires verified addresses) when a Resend key is set
- ✅ loadConfig reads session lifetimes
- ✅ loadConfig reads WEB_DIST_DIR so the API can also serve the built web app

**`apps/api/test/error-handler.test.ts`**

- ✅ errorHandler maps an AppError to its status, code, message and details
- ✅ errorHandler handles errors from async handlers (Express 5 promise rejection)
- ✅ errorHandler hides unexpected errors behind a generic 500
- ✅ AppError is a real Error with a name, so stack traces and instanceof work

**`apps/api/test/paging.test.ts`**

- ✅ paged lists pages my bookings with totals
- ✅ paged lists pages my support requests with totals
- ✅ paged lists pages the support inbox with totals

**`apps/api/test/rate-limits.test.ts`**

- ✅ rate limits on customer actions limits bookings, messages and feedback per customer, not per site
- ✅ rate limits on customer actions does not limit support staff answering customers
- ✅ rate limits on customer actions limits how many support requests a customer opens

**`apps/api/test/web-app.test.ts`**

- ✅ serving the web app (single-service deploy) serves the SPA at /
- ✅ serving the web app (single-service deploy) serves index.html for client-side routes, so deep links and reloads work
- ✅ serving the web app (single-service deploy) serves hashed assets with a long, immutable cache
- ✅ serving the web app (single-service deploy) keeps 404s for unknown API routes and missing assets
- ✅ serving the web app (single-service deploy) still answers the health check
- ✅ serving the web app (single-service deploy) does not serve the SPA for non-GET requests
- ✅ without a web build configured responds 404 at / (API-only, as in development)

**`apps/api/test/account/account.routes.test.ts`**

- ✅ account emails verifying an email address sends a link at sign-up; opening it verifies the address
- ✅ account emails verifying an email address rejects a used, unknown or expired link
- ✅ account emails verifying an email address sends a new link on request, while the address is unverified
- ✅ account emails verifying an email address treats support agents created by an admin as verified
- ✅ account emails resetting a forgotten password emails a link; the new password works, the old one and old sessions do not
- ✅ account emails resetting a forgotten password answers the same for unknown emails, and sends nothing
- ✅ account emails resetting a forgotten password uses each link once, checks the new password, and expires after an hour
- ✅ account emails when verified emails are required lets a customer book and ask support only once their email is verified
- ✅ account emails when verified emails are required never holds up staff

**`apps/api/test/account/in-memory-email-token.repository.test.ts`**

- ✅ InMemoryEmailTokenRepository (EmailTokenRepository contract) consumes a token once, for its purpose only, returning its user
- ✅ InMemoryEmailTokenRepository (EmailTokenRepository contract) does not consume unknown or expired tokens
- ✅ InMemoryEmailTokenRepository (EmailTokenRepository contract) hands a token to exactly one of several racing requests

**`apps/api/test/account/notifications.test.ts`**

- ✅ email notifications confirms a booking by email
- ✅ email notifications tells the customer when support replies, resolves, and books their group
- ✅ email notifications does not email the customer about their own messages, and a failed email harms nothing

**`apps/api/test/account/resend-mailer.test.ts`**

- ✅ ResendMailer sends through the Resend API with the key and sender
- ✅ ResendMailer fails loudly when Resend refuses, without echoing the key

**`apps/api/test/auth/auth.middleware.test.ts`**

- ✅ requireAuth responds 401 when there is no Authorization header
- ✅ requireAuth responds 401 for a malformed header (Basic dXNlcjpwYXNz)
- ✅ requireAuth responds 401 for a malformed header (Bearer)
- ✅ requireAuth responds 401 for a malformed header (Bearer )
- ✅ requireAuth responds 401 for a malformed header (token:u1:USER)
- ✅ requireAuth responds 401 when the token is invalid
- ✅ requireAuth exposes the verified user on req.auth for a valid token
- ✅ requireAuth accepts the scheme in any case (RFC 7235)
- ✅ requireRole responds 403 FORBIDDEN for a USER on an admin route
- ✅ requireRole lets an ADMIN through
- ✅ requireRole accepts any of several roles (staff routes: ADMIN or SUPPORT)
- ✅ requireRole keeps SUPPORT out of admin-only routes
- ✅ requireRole fails closed (401) if a route forgot requireAuth

**`apps/api/test/auth/auth.routes.test.ts`**

- ✅ Auth routes POST /api/auth/register responds 201 with the public user and a token
- ✅ Auth routes POST /api/auth/register ignores a role sent by the client (no self-promotion to admin)
- ✅ Auth routes POST /api/auth/register responds 409 EMAIL_TAKEN for a duplicate email
- ✅ Auth routes POST /api/auth/register responds 400 VALIDATION_ERROR for missing name, naming the field
- ✅ Auth routes POST /api/auth/register responds 400 VALIDATION_ERROR for blank name, naming the field
- ✅ Auth routes POST /api/auth/register responds 400 VALIDATION_ERROR for invalid email, naming the field
- ✅ Auth routes POST /api/auth/register responds 400 VALIDATION_ERROR for password under 8 chars, naming the field
- ✅ Auth routes POST /api/auth/register responds 400 VALIDATION_ERROR for password over 72 chars (bcrypt limit), naming the field
- ✅ Auth routes POST /api/auth/register responds 400 VALIDATION_ERROR for name of the wrong type, naming the field
- ✅ Auth routes POST /api/auth/login responds 200 with the public user and a token
- ✅ Auth routes POST /api/auth/login accepts rememberMe and issues a long-lived token
- ✅ Auth routes POST /api/auth/login rejects a rememberMe that is not true or false
- ✅ Auth routes POST /api/auth/login responds 401 with a generic message for a wrong password
- ✅ Auth routes POST /api/auth/login responds 400 when credentials are missing
- ✅ Auth routes CORS allows the configured frontend origin
- ✅ Auth routes CORS does not allow other origins
- ✅ Auth routes sessions in an HttpOnly cookie sets a cookie scripts cannot read: for this browser session, or 30 days
- ✅ Auth routes sessions in an HttpOnly cookie starts a cookie session on sign-up too
- ✅ Auth routes sessions in an HttpOnly cookie authenticates with the cookie alone
- ✅ Auth routes sessions in an HttpOnly cookie logout ends the session: the cookie is cleared and stops working
- ✅ Auth routes sessions in an HttpOnly cookie logout with a bearer token revokes that token
- ✅ Auth routes sessions in an HttpOnly cookie blocks cross-site writes that ride on the cookie
- ✅ GET /api/auth/me returns the current user profile for a valid token
- ✅ GET /api/auth/me responds 401 without a token
- ✅ GET /api/auth/me responds 401 when the token belongs to a user that no longer exists
- ✅ auth rate limiting responds 429 RATE_LIMITED once an IP exceeds the auth limit
- ✅ auth rate limiting does not rate limit the health check

**`apps/api/test/auth/auth.service.test.ts`**

- ✅ AuthService register creates a USER and returns a token plus the public profile
- ✅ AuthService register stores a hash, never the plain password
- ✅ AuthService register never exposes the password hash in the result
- ✅ AuthService register normalises the email (trim + lower-case) so logins are case-insensitive
- ✅ AuthService register trims the name
- ✅ AuthService register rejects a duplicate email, whatever its case, with EMAIL_TAKEN
- ✅ AuthService login returns a token and the public profile for valid credentials
- ✅ AuthService login issues a long-lived token when the user asks to be remembered
- ✅ AuthService login accepts the email in any case
- ✅ AuthService login rejects a wrong password with a generic UNAUTHENTICATED error
- ✅ AuthService login rejects an unknown email with the very same error (no user enumeration)
- ✅ AuthService login still checks a password for unknown emails, so response time does not leak existence

**`apps/api/test/auth/bcrypt-password-hasher.test.ts`**

- ✅ BcryptPasswordHasher never returns the plain password
- ✅ BcryptPasswordHasher salts every hash, so equal passwords give different hashes
- ✅ BcryptPasswordHasher verifies the correct password and rejects a wrong one

**`apps/api/test/auth/in-memory-session.repository.test.ts`**

- ✅ InMemorySessionRepository (SessionRepository contract) finds an active session with its user's current role
- ✅ InMemorySessionRepository (SessionRepository contract) does not find unknown or expired sessions
- ✅ InMemorySessionRepository (SessionRepository contract) revokes one session, or all of a user's sessions, leaving others alone

**`apps/api/test/auth/session-token-service.test.ts`**

- ✅ SessionTokenService (server-side sessions) issues a random opaque token and stores only its hash
- ✅ SessionTokenService (server-side sessions) lasts 12 hours, or 30 days with "remember me"
- ✅ SessionTokenService (server-side sessions) reads the role fresh, so a change takes effect at once
- ✅ SessionTokenService (server-side sessions) can end one session (logout) or every session of a user
- ✅ SessionTokenService (server-side sessions) rejects garbage without saying why

**`apps/api/test/bookings/booking.routes.test.ts`**

- ✅ Booking routes authentication post /api/events/00000000-0000-0000-0000-000000000000/book responds 401 without a token
- ✅ Booking routes authentication post /api/events/00000000-0000-0000-0000-000000000000/add-seats responds 401 without a token
- ✅ Booking routes authentication get /api/bookings/me responds 401 without a token
- ✅ Booking routes authentication post /api/bookings/00000000-0000-0000-0000-000000000000/cancel responds 401 without a token
- ✅ Booking routes POST /api/events/:id/book responds 201 with the booking and takes the seats
- ✅ Booking routes POST /api/events/:id/book responds 400 for tickets=0 and leaves seats unchanged (BR-2)
- ✅ Booking routes POST /api/events/:id/book responds 400 for tickets=-1 and leaves seats unchanged (BR-2)
- ✅ Booking routes POST /api/events/:id/book responds 400 for tickets=1.5 and leaves seats unchanged (BR-2)
- ✅ Booking routes POST /api/events/:id/book responds 400 for tickets="2" and leaves seats unchanged (BR-2)
- ✅ Booking routes POST /api/events/:id/book responds 400 for tickets=null and leaves seats unchanged (BR-2)
- ✅ Booking routes POST /api/events/:id/book responds 409 INSUFFICIENT_SEATS for more than available, seats unchanged (BR-2)
- ✅ Booking routes POST /api/events/:id/book responds 409 EVENT_ALREADY_STARTED once the event has started (BR-3)
- ✅ Booking routes POST /api/events/:id/book responds 404 for event 00000000-0000-0000-0000-000000000000
- ✅ Booking routes POST /api/events/:id/book responds 404 for event not-a-uuid
- ✅ Booking routes POST /api/events/:id/book Idempotency-Key replays the first booking with 200 and Idempotent-Replayed
- ✅ Booking routes POST /api/events/:id/book Idempotency-Key responds 400 for a malformed key
- ✅ Booking routes POST /api/events/:id/book Idempotency-Key responds 422 when a key is reused for a different booking
- ✅ Booking routes POST /api/events/:id/add-seats (admin only) adds seats and returns the updated event
- ✅ Booking routes POST /api/events/:id/add-seats (admin only) responds 403 for a regular user
- ✅ Booking routes POST /api/events/:id/add-seats (admin only) responds 400 for seats=0
- ✅ Booking routes POST /api/events/:id/add-seats (admin only) responds 400 for seats=-3
- ✅ Booking routes POST /api/events/:id/add-seats (admin only) responds 400 for seats=2.5
- ✅ Booking routes POST /api/events/:id/add-seats (admin only) responds 400 for seats="50"
- ✅ Booking routes POST /api/events/:id/add-seats (admin only) responds 404 for an unknown event
- ✅ Booking routes GET /api/bookings/me lists only the caller's bookings with the event and canCancel
- ✅ Booking routes GET /api/bookings/me shows bookings of a deleted event as cancelled
- ✅ Booking routes POST /api/bookings/:id/cancel (BR-5) cancels your own booking and returns the seats
- ✅ Booking routes POST /api/bookings/:id/cancel (BR-5) responds 404 for someone else's booking, the same as for a missing one
- ✅ Booking routes POST /api/bookings/:id/cancel (BR-5) responds 409 when cancelling twice
- ✅ Booking routes POST /api/bookings/:id/cancel (BR-5) responds 409 after the event has started
- ✅ Booking routes POST /api/bookings/:id/cancel (BR-5) responds 404 for booking 00000000-0000-0000-0000-000000000000
- ✅ Booking routes POST /api/bookings/:id/cancel (BR-5) responds 404 for booking not-a-uuid

**`apps/api/test/bookings/booking.schemas.test.ts`**

- ✅ bookTicketsSchema (BR-2: whole number, at least 1) accepts 1 tickets
- ✅ bookTicketsSchema (BR-2: whole number, at least 1) accepts 2 tickets
- ✅ bookTicketsSchema (BR-2: whole number, at least 1) accepts 500 tickets
- ✅ bookTicketsSchema (BR-2: whole number, at least 1) rejects zero
- ✅ bookTicketsSchema (BR-2: whole number, at least 1) rejects negative
- ✅ bookTicketsSchema (BR-2: whole number, at least 1) rejects fractional
- ✅ bookTicketsSchema (BR-2: whole number, at least 1) rejects a numeric string
- ✅ bookTicketsSchema (BR-2: whole number, at least 1) rejects null
- ✅ bookTicketsSchema (BR-2: whole number, at least 1) rejects NaN
- ✅ bookTicketsSchema (BR-2: whole number, at least 1) rejects Infinity
- ✅ bookTicketsSchema (BR-2: whole number, at least 1) rejects missing
- ✅ bookTicketsSchema (BR-2: whole number, at least 1) explains the rule in the error message
- ✅ addSeatsSchema accepts a positive whole number of seats
- ✅ addSeatsSchema rejects 0
- ✅ addSeatsSchema rejects -5
- ✅ addSeatsSchema rejects 1.5
- ✅ addSeatsSchema rejects 50
- ✅ addSeatsSchema rejects null
- ✅ idempotencyKeySchema is optional
- ✅ idempotencyKeySchema accepts a UUID or other short token
- ✅ idempotencyKeySchema rejects ""
- ✅ idempotencyKeySchema rejects "has spaces"
- ✅ idempotencyKeySchema rejects "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
- ✅ idempotencyKeySchema rejects "semi;colon"

**`apps/api/test/bookings/booking.service.test.ts`**

- ✅ BookingService book returns the booking with prices in major units
- ✅ BookingService book explains how many seats are left when asking for too many (BR-2)
- ✅ BookingService book limits each person to 10 tickets per event and points to support for more
- ✅ BookingService book says "sold out" when no seats are left
- ✅ BookingService book refuses an event that has started (BR-3)
- ✅ BookingService book responds NOT_FOUND for an unknown event
- ✅ BookingService book replays a request with the same idempotency key
- ✅ BookingService book rejects an idempotency key reused for a different booking with 422
- ✅ BookingService listMine shows each booking with its event and whether it can still be cancelled
- ✅ BookingService listMine marks confirmed bookings as not cancellable once the event has started
- ✅ BookingService cancel (BR-5) cancels your own booking before the event starts
- ✅ BookingService cancel (BR-5) treats someone else's booking as not found, so ids reveal nothing
- ✅ BookingService cancel (BR-5) refuses to cancel twice
- ✅ BookingService cancel (BR-5) refuses once the event has started
- ✅ BookingService cancel (BR-5) responds NOT_FOUND for an unknown booking

**`apps/api/test/bookings/in-memory-booking.repository.test.ts`**

- ✅ InMemoryBookingRepository (BookingRepository contract) book takes the seats and stores the booking with a price snapshot (BR-4)
- ✅ InMemoryBookingRepository (BookingRepository contract) book can sell the very last seats
- ✅ InMemoryBookingRepository (BookingRepository contract) book refuses more tickets than are available and leaves seats unchanged (BR-2)
- ✅ InMemoryBookingRepository (BookingRepository contract) book refuses an event that is already started (BR-3)
- ✅ InMemoryBookingRepository (BookingRepository contract) book refuses an event that is starting exactly now (BR-3)
- ✅ InMemoryBookingRepository (BookingRepository contract) book refuses unknown and deleted events
- ✅ InMemoryBookingRepository (BookingRepository contract) book keeps the booked price when the event price changes later (BR-4)
- ✅ InMemoryBookingRepository (BookingRepository contract) concurrency (no overbooking) sells exactly the available seats when 30 requests race for 10 seats
- ✅ InMemoryBookingRepository (BookingRepository contract) concurrency (no overbooking) never sells more than the stock with mixed ticket counts
- ✅ InMemoryBookingRepository (BookingRepository contract) booking for a support request links the booking to the request in the same step
- ✅ InMemoryBookingRepository (BookingRepository contract) booking for a support request books a request once when staff race, even for different accounts
- ✅ InMemoryBookingRepository (BookingRepository contract) ticket limit per person per event counts everything the person already holds for the event
- ✅ InMemoryBookingRepository (BookingRepository contract) ticket limit per person per event does not count cancelled bookings or other people
- ✅ InMemoryBookingRepository (BookingRepository contract) ticket limit per person per event holds under concurrency: one person racing 5 bookings of 3 gets at most 10
- ✅ InMemoryBookingRepository (BookingRepository contract) ticket limit per person per event applies no limit when none is given (staff booking for a customer)
- ✅ InMemoryBookingRepository (BookingRepository contract) ticket limit per person per event records who made a booking on a customer’s behalf
- ✅ InMemoryBookingRepository (BookingRepository contract) idempotency replays the original booking for a repeated key and takes seats once
- ✅ InMemoryBookingRepository (BookingRepository contract) idempotency creates one booking when the same key is sent concurrently
- ✅ InMemoryBookingRepository (BookingRepository contract) idempotency scopes keys per user
- ✅ InMemoryBookingRepository (BookingRepository contract) idempotency refuses to reuse a key for a different booking
- ✅ InMemoryBookingRepository (BookingRepository contract) listForUser returns only the user's bookings, newest first, with an event summary
- ✅ InMemoryBookingRepository (BookingRepository contract) listForUser is empty for a user without bookings
- ✅ InMemoryBookingRepository (BookingRepository contract) listForUser pages a user's bookings, newest first, and counts them
- ✅ InMemoryBookingRepository (BookingRepository contract) cancel (BR-5) marks the booking cancelled and returns its seats
- ✅ InMemoryBookingRepository (BookingRepository contract) cancel (BR-5) cannot cancel twice, and seats come back only once
- ✅ InMemoryBookingRepository (BookingRepository contract) cancel (BR-5) returns seats once even when two cancels race
- ✅ InMemoryBookingRepository (BookingRepository contract) cancel (BR-5) cannot cancel once the event has started
- ✅ InMemoryBookingRepository (BookingRepository contract) cancel (BR-5) reports unknown bookings
- ✅ InMemoryBookingRepository (BookingRepository contract) interaction with events deleting an event cancels its confirmed bookings only
- ✅ InMemoryBookingRepository (BookingRepository contract) interaction with events addSeats increases stock for live events only

**`apps/api/test/events/event.routes.test.ts`**

- ✅ Event routes authentication lets visitors browse without logging in: the list, a search and one event
- ✅ Event routes authentication post /api/events responds 401 without logging in
- ✅ Event routes authentication put /api/events/00000000-0000-0000-0000-000000000000 responds 401 without logging in
- ✅ Event routes authentication post /api/events/00000000-0000-0000-0000-000000000000/book responds 401 without logging in
- ✅ Event routes authentication delete /api/events/00000000-0000-0000-0000-000000000000 responds 401 without logging in
- ✅ Event routes POST /api/events (admin only) creates the event and returns it with a normalised code and major-unit price
- ✅ Event routes POST /api/events (admin only) responds 403 for a regular user
- ✅ Event routes POST /api/events (admin only) responds 400 with field errors for an invalid event
- ✅ Event routes POST /api/events (admin only) responds 400 for an event in the past
- ✅ Event routes POST /api/events (admin only) responds 409 EVENT_CODE_TAKEN for a duplicate code in any case (BR-1)
- ✅ Event routes GET /api/events lists upcoming events, soonest first, with paging metadata
- ✅ Event routes GET /api/events supports page and pageSize
- ✅ Event routes GET /api/events/search filters by name, category and price range
- ✅ Event routes GET /api/events/search responds 400 for an impossible range
- ✅ Event routes GET /api/events/:id returns the event
- ✅ Event routes GET /api/events/:id responds 404 for 00000000-0000-0000-0000-000000000000
- ✅ Event routes GET /api/events/:id responds 404 for not-a-uuid
- ✅ Event routes PUT /api/events/:id (admin only) updates only the fields sent
- ✅ Event routes PUT /api/events/:id (admin only) responds 403 for a regular user
- ✅ Event routes PUT /api/events/:id (admin only) responds 400 for an empty update
- ✅ Event routes PUT /api/events/:id (admin only) responds 409 when taking another event's code (BR-1)
- ✅ Event routes PUT /api/events/:id (admin only) responds 404 for an unknown event
- ✅ Event routes DELETE /api/events/:id (admin only) responds 204 and the event is gone
- ✅ Event routes DELETE /api/events/:id (admin only) responds 403 for a regular user
- ✅ Event routes DELETE /api/events/:id (admin only) responds 404 for an unknown event

**`apps/api/test/events/event.schemas.test.ts`**

- ✅ createEventSchema normalises a valid event: code upper-cased, text trimmed, category upper-cased, date parsed
- ✅ createEventSchema stores the venue's time zone (IANA name), defaulting to India
- ✅ createEventSchema rejects unknown time zone
- ✅ createEventSchema rejects code too short
- ✅ createEventSchema rejects code with spaces
- ✅ createEventSchema rejects code too long
- ✅ createEventSchema rejects blank name
- ✅ createEventSchema rejects blank venue
- ✅ createEventSchema rejects unknown category
- ✅ createEventSchema rejects date without timezone
- ✅ createEventSchema rejects not a date
- ✅ createEventSchema rejects negative price
- ✅ createEventSchema rejects price with 3 decimals
- ✅ createEventSchema rejects price as a string
- ✅ createEventSchema rejects negative seats
- ✅ createEventSchema rejects fractional seats
- ✅ createEventSchema accepts a free event with zero seats left
- ✅ createEventSchema requires every field
- ✅ updateEventSchema accepts a partial update and normalises it
- ✅ updateEventSchema rejects an empty update
- ✅ updateEventSchema still validates the fields that are sent
- ✅ searchEventsSchema applies paging defaults when no query is given
- ✅ searchEventsSchema coerces query-string values and treats empty strings as "not set"
- ✅ searchEventsSchema rejects from after to
- ✅ searchEventsSchema rejects minPrice above maxPrice
- ✅ searchEventsSchema rejects negative minPrice
- ✅ searchEventsSchema rejects page 0
- ✅ searchEventsSchema rejects pageSize over 100
- ✅ searchEventsSchema rejects non-numeric price

**`apps/api/test/events/event.service.test.ts`**

- ✅ EventService create returns the event with the price in major units
- ✅ EventService create stores the price in minor units
- ✅ EventService create rejects a start time in the past with VALIDATION_ERROR on startsAt
- ✅ EventService create rejects a start time exactly now with VALIDATION_ERROR on startsAt
- ✅ EventService create rejects a duplicate code with EVENT_CODE_TAKEN naming the code (BR-1)
- ✅ EventService getById returns an existing event
- ✅ EventService getById throws NOT_FOUND for an unknown event
- ✅ EventService update applies a partial update, converting the price
- ✅ EventService update allows re-sending the event its own code
- ✅ EventService update rejects another event's code with EVENT_CODE_TAKEN (BR-1)
- ✅ EventService update rejects moving the event into the past
- ✅ EventService update throws NOT_FOUND for an unknown event
- ✅ EventService delete removes the event from view
- ✅ EventService delete throws NOT_FOUND for an unknown or already deleted event
- ✅ EventService search returns a page of upcoming events with paging metadata
- ✅ EventService search returns later pages
- ✅ EventService search filters prices given in major units
- ✅ EventService search drops events once their start time has passed
- ✅ EventService search reports zero pages when nothing matches
- ✅ EventService.addSeats adds seats and returns the updated event
- ✅ EventService.addSeats responds NOT_FOUND for an unknown event

**`apps/api/test/events/in-memory-event.repository.test.ts`**

- ✅ InMemoryEventRepository (EventRepository contract) create / findById / findByCode stores an event and returns it with id and timestamps
- ✅ InMemoryEventRepository (EventRepository contract) create / findById / findByCode returns null for unknown ids and codes
- ✅ InMemoryEventRepository (EventRepository contract) create / findById / findByCode rejects a duplicate code with EVENT_CODE_TAKEN
- ✅ InMemoryEventRepository (EventRepository contract) update applies a partial patch and returns the updated event
- ✅ InMemoryEventRepository (EventRepository contract) update rejects taking another event's code with EVENT_CODE_TAKEN
- ✅ InMemoryEventRepository (EventRepository contract) update returns null for an unknown id
- ✅ InMemoryEventRepository (EventRepository contract) softDelete hides the event from findById and search but keeps its code reserved
- ✅ InMemoryEventRepository (EventRepository contract) softDelete returns false for an unknown or already deleted event, and update ignores it
- ✅ InMemoryEventRepository (EventRepository contract) search returns only upcoming events, soonest first, with the total
- ✅ InMemoryEventRepository (EventRepository contract) search matches q against the name, case-insensitively
- ✅ InMemoryEventRepository (EventRepository contract) search matches venue as a case-insensitive substring
- ✅ InMemoryEventRepository (EventRepository contract) search filters by exact category
- ✅ InMemoryEventRepository (EventRepository contract) search filters by an inclusive date range
- ✅ InMemoryEventRepository (EventRepository contract) search never returns past events, even when "from" is in the past
- ✅ InMemoryEventRepository (EventRepository contract) search filters by an inclusive price range in minor units
- ✅ InMemoryEventRepository (EventRepository contract) search combines filters with AND
- ✅ InMemoryEventRepository (EventRepository contract) search pages with skip/take while total counts every match
- ✅ InMemoryEventRepository (EventRepository contract) search treats q as plain text, not a pattern

**`apps/api/test/locale/geo.service.test.ts`**

- ✅ GeoService locates a public IP through the lookup service
- ✅ GeoService accepts IPv4 addresses written in IPv6 form, as Node reports them
- ✅ GeoService never sends a private or local address (127.0.0.1) to the service
- ✅ GeoService never sends a private or local address (::1) to the service
- ✅ GeoService never sends a private or local address (10.1.2.3) to the service
- ✅ GeoService never sends a private or local address (192.168.0.5) to the service
- ✅ GeoService never sends a private or local address (172.20.0.1) to the service
- ✅ GeoService never sends a private or local address (::ffff:127.0.0.1) to the service
- ✅ GeoService never sends a private or local address () to the service
- ✅ GeoService caches each IP for a day, so one visitor costs one lookup
- ✅ GeoService answers "unknown" instead of failing when the service is down

**`apps/api/test/locale/http-adapters.test.ts`**

- ✅ IpapiGeoLookup (ipapi.co) maps country, time zone and currency
- ✅ IpapiGeoLookup (ipapi.co) returns null for addresses the service cannot place
- ✅ IpapiGeoLookup (ipapi.co) throws on an HTTP error (e.g. rate limited), so callers can fall back
- ✅ OpenErApiRates (open.er-api.com) maps the latest rates for a base currency
- ✅ OpenErApiRates (open.er-api.com) throws when the service reports an error

**`apps/api/test/locale/locale.routes.test.ts`**

- ✅ GET /api/locale returns the visitor's country, time zone and currency, without needing a login
- ✅ GET /api/locale answers with nulls when the location is unknown (e.g. local development)
- ✅ GET /api/rates returns exchange rates from INR, cacheable for an hour

**`apps/api/test/locale/rates.service.test.ts`**

- ✅ RatesService returns rates from INR, the currency prices are stored in
- ✅ RatesService fetches at most every 6 hours
- ✅ RatesService keeps serving the last good rates when a refresh fails
- ✅ RatesService falls back to INR only when no rates have ever loaded

**`apps/api/test/shared/money.test.ts`**

- ✅ money toMinor(0) is 0
- ✅ money toMinor(1) is 100
- ✅ money toMinor(499.5) is 49950
- ✅ money toMinor(19.99) is 1999
- ✅ money toMinor(0.07) is 7
- ✅ money toMinor(1000000) is 100000000
- ✅ money fromMinor(1999) is 19.99
- ✅ money fromMinor(0) is 0
- ✅ money fromMinor(49950) is 499.5
- ✅ money toMinor rejects 1.005 (not a non-negative amount with at most 2 decimals)
- ✅ money toMinor rejects 0.001 (not a non-negative amount with at most 2 decimals)
- ✅ money toMinor rejects NaN (not a non-negative amount with at most 2 decimals)
- ✅ money toMinor rejects Infinity (not a non-negative amount with at most 2 decimals)
- ✅ money toMinor rejects -1 (not a non-negative amount with at most 2 decimals)
- ✅ money hasAtMostTwoDecimals tells valid prices from invalid ones

**`apps/api/test/users/ensure-admin.test.ts`**

- ✅ ensureAdmin creates an ADMIN with a normalised email and hashed password
- ✅ ensureAdmin is idempotent: running it twice keeps one admin
- ✅ ensureAdmin refuses to silently promote an existing USER with that email
- ✅ ensureAdmin rejects a weak admin password

**`apps/api/test/users/staff.routes.test.ts`**

- ✅ /api/admin/staff (admins manage support staff) lets an admin create a support account that can then log in
- ✅ /api/admin/staff (admins manage support staff) is admin-only
- ✅ /api/admin/staff (admins manage support staff) validates like registration and rejects a taken email
- ✅ /api/admin/staff (admins manage support staff) lists admins and support staff, not customers
- ✅ /api/admin/staff (admins manage support staff) removing a support agent makes the agent a customer again and ends their sessions at once
- ✅ /api/admin/staff (admins manage support staff) removing a support agent only removes support agents, and only admins can

**`apps/api/test/support/in-memory-support.repository.test.ts`**

- ✅ InMemorySupportRequestRepository (SupportRequestRepository contract) changes status only from the expected statuses, once, even when racing
- ✅ InMemorySupportRequestRepository (SupportRequestRepository contract) stores a request and lists it for its author, newest first, with the event
- ✅ InMemorySupportRequestRepository (SupportRequestRepository contract) lists by status for staff, oldest first, with who asked
- ✅ InMemorySupportRequestRepository (SupportRequestRepository contract) pages the inbox and a customer's requests, and counts them
- ✅ InMemorySupportRequestRepository (SupportRequestRepository contract) keeps the conversation in order, with who wrote each message
- ✅ InMemorySupportRequestRepository (SupportRequestRepository contract) updates status, handler and the booking made, and reports unknown ids

**`apps/api/test/support/support.routes.test.ts`**

- ✅ /api/support/requests asking lets a customer ask for a bulk booking for an account email
- ✅ /api/support/requests asking rejects a bulk request with no event
- ✅ /api/support/requests asking rejects a bulk request with 10 or fewer tickets
- ✅ /api/support/requests asking rejects a bulk request with a malformed account email
- ✅ /api/support/requests asking rejects a bulk request with an empty message
- ✅ /api/support/requests asking accepts a general question without an event, and 404s an unknown event
- ✅ /api/support/requests asking shows customers only their own requests, and staff an inbox by status
- ✅ /api/support/requests asking needs a login
- ✅ /api/support/requests the conversation lets support and the customer write back and forth without closing it
- ✅ /api/support/requests the conversation keeps other customers out of a conversation, and rejects empty messages
- ✅ /api/support/requests resolving, feedback and reopening support resolves; the customer confirms and the request closes
- ✅ /api/support/requests resolving, feedback and reopening the customer says it is not solved: the request reopens with their message
- ✅ /api/support/requests resolving, feedback and reopening only the author gives feedback, only after it is resolved; only staff resolve
- ✅ /api/support/requests support books a bulk request books the tickets on the account's email; they show in that customer's bookings
- ✅ /api/support/requests support books a bulk request without an account email, books on the account of whoever asked
- ✅ /api/support/requests support books a bulk request lets support change the number of tickets and the account before booking
- ✅ /api/support/requests support books a bulk request rejects booking with no tickets
- ✅ /api/support/requests support books a bulk request rejects booking with part of a ticket
- ✅ /api/support/requests support books a bulk request rejects booking with a malformed email
- ✅ /api/support/requests support books a bulk request can book for another registered account
- ✅ /api/support/requests support books a bulk request explains when no account uses the email, or seats run out
- ✅ /api/support/requests support books a bulk request is for staff, and only for bulk requests
- ✅ /api/support/requests when two people act at the same moment books a group request once, even if agents pick different accounts
- ✅ /api/support/requests when two people act at the same moment resolves a request once
- ✅ /api/support/requests when two people act at the same moment takes one answer when "yes" and "no" arrive together

### Web

**`apps/web/src/lib/api.test.ts`**

- ✅ api client returns parsed JSON
- ✅ api client sends no token: the HttpOnly session cookie goes with same-origin requests
- ✅ api client sends JSON bodies and extra headers
- ✅ api client builds query strings, skipping empty values
- ✅ api client resolves an empty 204 or 202 to undefined
- ✅ api client turns the API error shape into an ApiError with field errors
- ✅ api client handles error responses that are not JSON (e.g. a proxy error page)
- ✅ api client reports network failures as NETWORK_ERROR
- ✅ api client tells the app the session ended when a request is rejected with 401

**`apps/web/src/hooks/theme.test.ts`**

- ✅ applySavedTheme puts the saved dark theme on <html> before anything renders
- ✅ applySavedTheme leaves the light theme without the dark class

**`apps/web/src/features/bookings/booking-dialog.test.tsx`**

- ✅ booking dialog books the chosen number of tickets and confirms it
- ✅ booking dialog never offers more tickets than there are seats
- ✅ booking dialog rejects zero and fractional ticket counts before calling the API
- ✅ booking dialog explains when someone else took the seats first, and refreshes availability
- ✅ booking dialog reuses the same Idempotency-Key when retrying after a network failure
- ✅ booking dialog closes on Escape and returns focus to the Book button

**`apps/web/src/features/bookings/my-bookings.test.tsx`**

- ✅ My bookings lists upcoming bookings separately from past and cancelled ones
- ✅ My bookings cancels a booking after confirmation
- ✅ My bookings keeps the booking when the user changes their mind
- ✅ My bookings shows why a cancellation failed and refreshes the list
- ✅ My bookings invites the user to browse events when they have no bookings
- ✅ my bookings: many of them comes in pages

**`apps/web/src/features/admin/admin.test.tsx`**

- ✅ admin: manage events lists events in a table
- ✅ admin: manage events creates an event
- ✅ admin: manage events validates the form with the API rules before sending
- ✅ admin: manage events shows a taken code and server-side field errors next to their fields
- ✅ admin: manage events edits an event, sending only what changed
- ✅ admin: manage events shows and edits the start time in the venue's own time zone
- ✅ admin: manage events adds seats to an event
- ✅ admin: manage events rejects adding zero or fractional seats
- ✅ admin: manage events deletes an event after confirmation

**`apps/web/src/features/admin/staff.test.tsx`**

- ✅ admin: support staff is reachable from the admin events page and lists the team with roles
- ✅ admin: support staff adds a support agent and shows them in the list
- ✅ admin: support staff checks the form first, and shows a taken email on its field
- ✅ admin: support staff is for admins only: support agents are sent back to events
- ✅ admin: support staff removes a support agent after confirming, and never offers it for admins

**`apps/web/src/features/events/currency.test.tsx`**

- ✅ local currency and time, from the visitor location shows the rupee price with an approximate local price for visitors abroad
- ✅ local currency and time, from the visitor location shows rupees only to visitors in India
- ✅ local currency and time, from the visitor location lets the visitor pick another currency, and remembers the choice
- ✅ local currency and time, from the visitor location uses the time zone from the visitor location for "your time"
- ✅ local currency and time, from the visitor location falls back to rupees when the visitor cannot be located

**`apps/web/src/features/events/events.test.tsx`**

- ✅ events dashboard shows upcoming events as cards with date, venue, price and seats left
- ✅ events dashboard shows the venue's local time, plus the viewer's own time when it differs
- ✅ events dashboard flags low availability and disables booking when sold out
- ✅ events dashboard searches as you type and keeps the search in the URL
- ✅ events dashboard filters by category with toggle chips
- ✅ events dashboard applies venue, date and price filters
- ✅ events dashboard restores filters from a shared link
- ✅ events dashboard says when nothing matches and lets the user clear filters
- ✅ events dashboard shows a helpful message when there are no upcoming events at all
- ✅ events dashboard shows errors with a retry button
- ✅ events dashboard pages through results
- ✅ events dashboard starts again from page 1 when a filter changes

**`apps/web/src/features/events/public-browsing.test.tsx`**

- ✅ visitors browse without an account shows the events to a visitor, with Log in and Sign up in the header
- ✅ visitors browse without an account asks a visitor to log in to book, then brings them back to the booking
- ✅ event page opens from a card and shows the details, with booking
- ✅ event page can be shared: a visitor opens the link directly
- ✅ event page says when an event does not exist (or was removed)

**`apps/web/src/features/auth/account-emails.test.tsx`**

- ✅ forgotten password is linked from the login page and emails a reset link
- ✅ forgotten password sets a new password from the emailed link
- ✅ forgotten password explains an expired link and offers a new one
- ✅ confirming an email address confirms from the emailed link and drops the reminder
- ✅ confirming an email address says when the link no longer works
- ✅ confirming an email address reminds an unconfirmed customer, and sends the link again on request
- ✅ confirming an email address does not nag a confirmed customer

**`apps/web/src/features/auth/auth.test.tsx`**

- ✅ authentication route protection sends logged-out visitors to the login page
- ✅ authentication route protection restores a saved session on reload and shows who is logged in
- ✅ authentication route protection drops a saved session the server no longer accepts
- ✅ authentication route protection keeps regular users out of admin pages
- ✅ authentication route protection lets admins in and shows them the Admin link
- ✅ authentication route protection sends logged-in users away from the login page
- ✅ authentication login logs in and returns to the page the user originally asked for
- ✅ authentication login remembers the login across browser restarts only when "Remember me" is ticked
- ✅ authentication login keeps a normal login for this browser session only
- ✅ authentication login shows the server message for wrong credentials
- ✅ authentication login validates in the browser before calling the API
- ✅ authentication register creates the account, logs in and lands on the events page
- ✅ authentication register shows a taken email next to the email field
- ✅ authentication register enforces the password length rules from the API
- ✅ authentication logs out from the account menu, ending the session on the server
- ✅ authentication never sends a token header: the browser sends the HttpOnly cookie itself

**`apps/web/src/features/support/support.test.tsx`**

- ✅ Contact support (customers) sends a group booking request for an account email and lists it
- ✅ Contact support (customers) starts a message from a ready-made template
- ✅ Contact support (customers) checks the form before sending
- ✅ Contact support (customers) sends a general question without an event, and shows server errors
- ✅ Contact support (customers) chats with support on an open request
- ✅ Contact support (customers) asks whether a resolved request solved the problem; yes closes it
- ✅ Contact support (customers) reopens a resolved request with what is still wrong
- ✅ Contact support (customers) shows when support has booked a group request, with a link to the bookings
- ✅ Contact support (customers) keeps customers out of the staff inbox
- ✅ Support inbox (staff) replies without resolving, then resolves separately
- ✅ Support inbox (staff) books from a panel prefilled with the tickets and account, which support can adjust
- ✅ Support inbox (staff) prefills the requester's own email when the request names no account
- ✅ Support inbox (staff) checks the panel before booking, and shows why a booking failed
- ✅ Support inbox (staff) lists resolved and closed requests on their own tabs; admins use it too
- ✅ Booking more than the limit offers a group booking request when the 10-ticket limit is hit
- ✅ support: long lists and live updates pages the inbox
- ✅ support: long lists and live updates pages a customer's own requests
- ✅ support: long lists and live updates refreshes the inbox by itself, so new messages appear without reloading
- ✅ support: long lists and live updates warns staff when the tickets would go to someone else's account

### End-to-end

**`e2e/tests/accessibility.spec.ts`**

- ✅ accessibility, light theme › login and register pages (desktop)
- ✅ accessibility, light theme › events, booking dialog and My bookings (desktop)
- ✅ accessibility, light theme › admin screens (desktop)
- ✅ accessibility, light theme › support page and inbox (desktop)
- ✅ accessibility, dark theme › login and register pages (desktop)
- ✅ accessibility, dark theme › events, booking dialog and My bookings (desktop)
- ✅ accessibility, dark theme › admin screens (desktop)
- ✅ accessibility, dark theme › support page and inbox (desktop)

**`e2e/tests/admin.spec.ts`**

- ✅ admin manages events › creates an event in the form, and customers can find and book it (desktop)
- ✅ admin manages events › rejects a duplicate event code on the code field (desktop)
- ✅ admin manages events › edits, adds seats and deletes; deleting cancels customers’ bookings (desktop)
- ✅ admin manages support staff › adds a support agent, who can then log in and open the inbox (desktop)

**`e2e/tests/auth.spec.ts`**

- ✅ accounts and sessions › a visitor signs up, stays logged in across reloads, and logs out (desktop)
- ✅ accounts and sessions › after logging in, the user returns to the page they asked for (desktop)
- ✅ accounts and sessions › a wrong password is refused with a clear message (desktop)
- ✅ accounts and sessions › regular users cannot open the admin screens (desktop)

**`e2e/tests/booking.spec.ts`**

- ✅ booking tickets › book, see it in My bookings, cancel, and the seats come back (desktop)
- ✅ booking tickets › explains when someone else takes the seats first, without overbooking (desktop)
- ✅ booking tickets › two people grabbing the last seat at the same moment: exactly one gets it (desktop)

**`e2e/tests/support-requests.spec.ts`**

- ✅ support requests › a group booking: chat, support books it, adjusted, on the account, resolve, reopen, close (desktop)

**`e2e/tests/mobile.spec.ts`**

- ✅ on a phone: bottom tab bar, and booking works in the bottom sheet (mobile)

</details>
