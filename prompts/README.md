# AI prompts: a guide to the raw exports

> **This page is a curated summary.** The complete, unedited chat exports are the other
> files in this folder. If a secret had to be removed from them, it is replaced with
> `[REDACTED]` and listed at the bottom of this page. Nothing else is changed.

The whole project was built in conversation with **Claude (Opus 5.5) in Claude Code**,
one sprint at a time. Each sprint started only when I asked for it, so I could review the
previous one first. Every commit that AI helped write ends with a
`Co-authored-by: Claude Opus 5.5` trailer.

## The prompts that shaped the project

Quoted exactly as typed, typos included.

### 1. Planning: the SDLC plan

> there is a pdf in the folder think like a senior software developer and create a plan
> for createing that project use sdlc software development life cycle including all phase
> and create a creation plan for this so that we can make this projects scalable and
> standout unique from the crowd

**Why it worked:** it named a role (senior developer), a method (the full SDLC), and two
quality goals (scalable, and stands out), instead of asking for code straight away.

**Result:** [`PROJECT_PLAN.md`](../PROJECT_PLAN.md): requirements, architecture, a sprint
plan, the testing strategy and risks. Every later sprint followed it.

### 2. Sprint 0: foundations

> Yes, start Sprint 0

Decisions I made when asked:
- install Node.js and Git with winget;
- use Docker Desktop for PostgreSQL;
- move the project to `C:\dev\event-booking`.

I also set my own Git identity, instead of letting the AI enter credentials.

**Result:** `4ea8ba0`: monorepo, tooling, database schema, CI, commit hooks.

### 3. Sprint 1: API core and authentication

> Start Sprint 1

**Result:** `876d9e9` … `d3b475a`:
- health check and consistent errors;
- validated config;
- bcrypt and JWT;
- register, login and `GET /me`;
- role guards;
- admin seeding;
- rate limiting.

Every feature is a failing-test commit followed by the code that passes it.

### 4. Sprint 2: events

> Start Sprint 2

**Result:** `a6a2e66` … `0338111`:
- event create, update, delete and search;
- money stored in minor units;
- unique event codes;
- the same repository contract tests run against an in-memory fake and real PostgreSQL.

### 5. Sprint 3: bookings, no overbooking

> Yes, install it

(Docker Desktop, so the tests could use a real database.)

> Start Sprint 3

**Result:** `c7e23aa` … `d2913a3`:
- booking, add-seats, My Bookings and cancellation;
- overbooking prevented by an atomic, guarded update;
- idempotency keys for safe retries.

Verified with 40 simultaneous requests for 10 seats: exactly 10 succeeded.

### 6. Sprint 4: the React frontend

> Start Sprint 4

**Result:** `3866ee9` … `a0a05d6`:
- login and register;
- events dashboard with search and filters kept in the URL;
- booking dialog and My Bookings;
- admin screens;
- light and dark themes, and a phone layout.

Then a walkthrough in a real browser, which found layout and contrast fixes.

### 7. Sprint 5: end-to-end tests and documentation

> Start Sprint 5

**Result:** `304c4e6` … `cde027b`:
- Playwright end-to-end tests against the real stack, including a race for the last seat;
- accessibility scans in both themes;
- E2E tests in CI;
- the [test report](../docs/TEST_REPORT.md) and the [README](../README.md).

### 8. Shipping: GitHub and a live deployment

> GitHub pe fresh repo bana ke push kar do

(Push to a fresh GitHub repo.) I installed the GitHub CLI and signed in myself. Then the
repo was created and pushed, and CI passed on GitHub. Follow-up: `dfb3556` updated the
CI actions to Node 24.

> theek h looks good ab eek kaam kar admin@example m events add karde kuch so that we start auditing it

(Add demo events as the admin, so I can start auditing.) Ten varied events were added
through the API: sold out, low stock, free, and one starting within two days.

> railway p deploy karde

(Deploy on Railway.) **Result:** `d2a2819` … `3e285dd`:
- the API also serves the built web app (failing tests first, then the code);
- a Dockerfile, tested locally before uploading;
- Railway PostgreSQL;
- production secrets generated as random values and set only on Railway.

Live at https://stubly-production.up.railway.app.

> live pe bhi demo events add kar do

(Add the demo events on the live site too.) After that, a flaky CI accessibility check
was found and fixed in `f6199f2`.

## How I worked with the AI

- **One step at a time.** Short "Start Sprint N" prompts worked because the plan from
  prompt 1 already defined each sprint. Pausing between sprints let me check the work
  before moving on.
- **The decisions stayed mine.** Installs, where the project lives, my Git identity and
  credentials, and when to move on were my calls. The AI asked instead of assuming.
- **Test-first by design.** The plan asked for TDD, so the history shows failing-test
  commits followed by the code that passes them.
- **Honest records.** These prompts are kept raw, and AI involvement is marked on every
  commit, as the assessment asks.

## Files in this folder

| File | What it is |
|---|---|
| `README.md` | This guide (curated). |
| `claude-code-session-transcript.jsonl` | The full, unedited Claude Code session, exported from the Claude desktop app (one JSON record per line). |
| `claude-code-session-1eac190b.jsonl` | The same session's own log file from that export, kept as exported. |

### Redactions

Only these values were replaced with `[REDACTED]` in both `.jsonl` files. Nothing else
was changed, and every line is still valid JSON.

| What | Why |
|---|---|
| My Claude account email | Personal information |
| My Git email | Personal information (it already appears as the commit author) |
| The password of a throwaway local test account | A credential; the account was deleted after testing |
| My local development JWT secret and admin password | Credentials for my local copy only (from my `.env`) |

A scan of both files found none of the production secrets: no Railway JWT secret, admin
password or database password, no Railway login token, login tokens or API keys.
The app's own session files from the export (settings and one screenshot) were left
out, because they are not part of the conversation.
