# E2E Testing Strategy for CI Release-Candidate Validation — Design Spec

## Intent & why

Final gate before shipping a release candidate. Unit tests (Vitest) cover
isolated logic; nothing currently exercises the app end-to-end through a
real browser against a real (local) Supabase stack. This spec adopts an
e2e stack and proves it with the first real user flow: DJ magic-link login,
captured via Mailpit.

## Goals

- Pick one e2e framework and wire it into CI as an RC gate.
- Prove the stack works with a real flow: DJ submits email → magic link
  lands in Mailpit → clicking it establishes a session → lands on `/dj`.
- Leave a pattern later tests (realtime DJ/guest/display sync, question
  flow, leaderboard) can follow without re-deriving infrastructure.

## Non-goals

- Realtime multi-client (DJ ↔ guest ↔ display) e2e tests — out of scope
  for this pass; the design spec already scoped that as manual-only for
  now. This spec only proves the harness with login.
- Testing against a deployed/staging environment — this targets the local
  Supabase stack (`supabase start`) only.
- Visual regression / screenshot testing.

## Anti-goals

- Flaky, timing-dependent polling of Mailpit without bounded retries.
- Coupling e2e tests to Vitest's runner or config — kept fully separate.

## Constraints

- Supabase local dev already ships Mailpit as `local_smtp` on port `54324`
  (`supabase/config.jsonc`) — no extra service to stand up or operate.
- Auth uses PKCE (`signInWithOtp` + `/auth/callback` exchanging `code` for
  a session) — the e2e test must drive this through a real browser
  navigation, not call Supabase APIs directly, to prove the actual user
  path works.
- No existing CI workflow in `.github/` — this is the first one.

## Approaches considered

Framework choice was the only open fork; approved by the user:

- **Playwright (chosen)** — first-party Next.js support, bundled test
  runner + CI reporter, trivial multi-context/multi-tab browser sessions.
  Matters later: DJ + guest + display realtime tests need multiple
  independent browser contexts hitting the same session concurrently.
  Official `microsoft/playwright-github-action` for CI setup.
- **Cypress** — mature ecosystem, but weak multi-tab/multi-origin support,
  which would block the realtime multi-client tests this harness is meant
  to grow into. Rejected for that reason.

## Decisions (how it gets built)

- New `e2e/` directory, `@playwright/test`, separate from Vitest. `test`
  script stays unit-only (`vitest run`); add `test:e2e` (`playwright test`).
- CI environment: GitHub Actions workflow runs `supabase start` (local
  Postgres/Auth/Realtime/Mailpit per `supabase/config.jsonc`), applies
  migrations, `next build && next start`, then runs Playwright against
  `localhost:3000`.
- Mailpit access: `e2e/helpers/mailpit.ts` polls Mailpit's HTTP API
  (`GET /api/v1/messages?query=to:<email>` on port `54324`) with bounded
  retries/timeout, fetches the matching message's raw body via
  `GET /api/v1/message/:id`, and regex-extracts the Supabase magic-link
  URL (`/auth/callback?code=...`).
- Each test generates a unique throwaway email (e.g. timestamp/uuid
  local-part) to avoid cross-run collisions in Mailpit's shared mailbox.
- First test, `e2e/dj-login.spec.ts`:
  1. Visit `/dj/login`, fill and submit the email form.
  2. Poll Mailpit for the message addressed to that email.
  3. Extract the magic-link URL from the message body.
  4. Navigate the Playwright page to that URL.
  5. Assert the page lands on `/dj` (proves `/auth/callback` exchanged the
     code and middleware recognizes the session).
- `.github/workflows/e2e.yml`: runs on PRs/pushes to `main` as the RC
  gate. Installs Supabase CLI, caches Playwright browsers, runs
  `supabase start`, runs `npm run test:e2e`, uploads the Playwright HTML
  report as an artifact on failure.

## What's left to the builder

- Exact Playwright config (`playwright.config.ts`): base URL, timeout
  values, reporter choice, retry count on CI.
- Exact bounded-retry/backoff parameters in the Mailpit poll helper.
- Whether `next start` runs in the same job step or a separate
  background step before Playwright starts (process lifecycle detail).
- Migration-apply command specifics (`supabase db reset` vs. CLI
  migration apply) — follow whatever the project already uses for local
  dev, if documented; otherwise builder's call.
