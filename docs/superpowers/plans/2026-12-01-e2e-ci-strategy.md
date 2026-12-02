# E2E CI Strategy (Playwright + Mailpit) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adopt Playwright as the e2e stack and wire a CI workflow that proves a release candidate by driving the real DJ magic-link login flow through Mailpit.

**Architecture:** A new `e2e/` directory holds Playwright specs and a Mailpit HTTP-polling helper, run by `playwright test` (fully separate from Vitest's unit tests). CI boots the local Supabase stack (`supabase start`, which applies `supabase/migrations/*` automatically on a fresh db), builds and starts the Next app, then runs the Playwright suite against it.

**Tech Stack:** `@playwright/test`, Supabase CLI (`supabase start`, already provides `local_smtp`/Mailpit on port `54324`), GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-01-e2e-ci-strategy-design.md`

## Global Constraints

- Mailpit HTTP API lives at port `54324` (`supabase/config.jsonc` `local_smtp.port`) — e2e helper must not hardcode a different port.
- Auth is PKCE (`signInWithOtp` + `/auth/callback?code=...`) — the test must navigate a real browser to the extracted link, never call Supabase Auth APIs directly.
- `e2e/**` must never be picked up by Vitest's default globs (`*.spec.ts`/`*.test.ts`), and Playwright must never be pointed at anything outside `e2e/`.
- Each test run must use a unique throwaway email — Mailpit's mailbox is shared across runs with no per-test isolation.

## Review Focus

- Mailpit never receives the mail (SMTP misconfigured, email never sent) — `waitForMagicLink` must time out with a clear error, not hang the CI job forever.
- Mail body has no magic-link URL in it (template changed, wrong email entirely) — `extractMagicLink` must throw a clear error rather than returning `undefined`/empty.
- Two test runs colliding on the same mailbox because emails aren't unique — each run must generate a fresh email so Mailpit's `to:` query can't match a stale message.
- The local app/Supabase stack isn't actually ready when Playwright starts hitting it — CI must wait for `localhost:3000` to respond before running tests, not just assume `next start` is up.
- A failing e2e run in CI gives no diagnosis — CI must upload the Playwright HTML report as an artifact on failure.

---

### Task 1: Playwright scaffolding

**Files:**
- Modify: `package.json` (add `@playwright/test` devDependency, add `"test:e2e": "playwright test"` script)
- Modify: `vitest.config.ts` (exclude `e2e/**` so Vitest never collects Playwright specs)
- Create: `playwright.config.ts`
- Modify: `.gitignore` (add `/playwright-report/`, `/test-results/`)

**Interfaces:**
- Produces: `playwright.config.ts` with `testDir: './e2e'`, `use.baseURL` from `process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000'` — later tasks' specs rely on relative `page.goto('/dj/login')` resolving against this baseURL.

- [ ] **Step 1: Install Playwright**

Run: `npm install -D @playwright/test && npx playwright install --with-deps chromium`

- [ ] **Step 2: Add `vitest.config.ts` exclude**

```ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { environment: 'node', exclude: ['**/node_modules/**', 'e2e/**'] },
})
```

- [ ] **Step 3: Write `playwright.config.ts`**

`testDir: './e2e'`, `fullyParallel: true`, `retries: process.env.CI ? 2 : 0`, `reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list'`, `use: { baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000', trace: 'on-first-retry' }`, `projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }]`.

- [ ] **Step 4: Add `test:e2e` script to `package.json`**

`"test:e2e": "playwright test"`

- [ ] **Step 5: Add `.gitignore` entries**

Append `/playwright-report/` and `/test-results/`.

- [ ] **Step 6: Verify both runners are isolated**

Run: `npm test` — expect existing unit tests still pass, no Playwright files mentioned.
Run: `npm run test:e2e` — expect "no tests found" (not an error) since `e2e/` is still empty.

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json vitest.config.ts playwright.config.ts .gitignore
git commit -m "chore: scaffold Playwright e2e test runner"
```

---

### Task 2: Mailpit helper

**Files:**
- Create: `e2e/helpers/mailpit.ts`
- Test: `e2e/helpers/mailpit.test.ts`

**Interfaces:**
- Produces: `extractMagicLink(rawBody: string): string` — throws `Error('no magic link found in email body')` if no match.
- Produces: `waitForMagicLink(opts: { baseUrl: string; email: string; timeoutMs?: number; intervalMs?: number }): Promise<string>` — polls Mailpit, returns the extracted link; throws `Error('timed out waiting for magic link email to <email>')` if `timeoutMs` (default `10000`) elapses. Default `intervalMs: 500`.
- Consumes (Task 3 and CI rely on this shape): Mailpit HTTP API — `GET {baseUrl}/api/v1/messages?query=to:<email>` returns `{ messages: [{ ID: string, ... }] }`; `GET {baseUrl}/api/v1/message/:ID` returns `{ Text: string, ... }`.

- [ ] **Step 1: Write failing tests for `extractMagicLink`**

```ts
import { test, expect } from '@playwright/test'
import { extractMagicLink } from './mailpit'

test('extracts the magic link URL from a raw email body', () => {
  const body = 'Hi,\n\nLog in here: https://app.example.test/auth/callback?code=abc123\n\nThanks'
  expect(extractMagicLink(body)).toBe('https://app.example.test/auth/callback?code=abc123')
})

test('throws when no magic link is present', () => {
  expect(() => extractMagicLink('no link in this body')).toThrow('no magic link found in email body')
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx playwright test e2e/helpers/mailpit.test.ts`
Expected: FAIL — `mailpit.ts` / `extractMagicLink` not found.

- [ ] **Step 3: Implement `extractMagicLink(rawBody: string): string` in `e2e/helpers/mailpit.ts`**

Match `rawBody` against a regex for a URL containing `/auth/callback` with a `code=` query param (e.g. `/https?:\/\/\S*\/auth\/callback\?\S*code=\S+/`), stripping any trailing punctuation/quotes the email template wraps it in. Throw if no match.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx playwright test e2e/helpers/mailpit.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 5: Write failing test for `waitForMagicLink` timeout**

```ts
test('waitForMagicLink times out when no mail arrives', async () => {
  await expect(
    waitForMagicLink({ baseUrl: 'http://127.0.0.1:1', email: 'nobody@example.test', timeoutMs: 200, intervalMs: 50 })
  ).rejects.toThrow('timed out waiting for magic link email to nobody@example.test')
})
```

- [ ] **Step 6: Run test to verify it fails**

Run: `npx playwright test e2e/helpers/mailpit.test.ts`
Expected: FAIL — `waitForMagicLink` not defined.

- [ ] **Step 7: Implement `waitForMagicLink` in `e2e/helpers/mailpit.ts`**

Loop until `Date.now() - start > timeoutMs`: `fetch` the messages endpoint for `email`; if `messages.length > 0`, `fetch` the first message's raw body by `ID`, run it through `extractMagicLink`, and return. Otherwise `await` a `intervalMs` sleep and retry. After the loop, throw the timeout error. Network errors from an unreachable `baseUrl` during polling should be treated the same as "not yet arrived" (swallow and retry) so the timeout path above is reachable.

- [ ] **Step 8: Run test to verify it passes**

Run: `npx playwright test e2e/helpers/mailpit.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 9: Commit**

```bash
git add e2e/helpers/mailpit.ts e2e/helpers/mailpit.test.ts
git commit -m "feat: add Mailpit polling helper for e2e tests"
```

---

### Task 3: DJ login e2e spec

**Files:**
- Create: `e2e/dj-login.spec.ts`

**Interfaces:**
- Consumes: `waitForMagicLink` from `e2e/helpers/mailpit.ts` (Task 2).

- [ ] **Step 1: Write the e2e test**

```ts
import { test, expect } from '@playwright/test'
import { waitForMagicLink } from './helpers/mailpit'

test('DJ logs in via magic link', async ({ page }) => {
  const email = `dj-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`

  await page.goto('/dj/login')
  await page.getByPlaceholder('you@example.com').fill(email)
  await page.getByRole('button', { name: 'Send magic link' }).click()

  const magicLink = await waitForMagicLink({
    baseUrl: process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324',
    email,
  })

  await page.goto(magicLink)
  await expect(page).toHaveURL(/\/dj$/)
})
```

- [ ] **Step 2: Start the local stack and run the test**

Run: `supabase start` (applies migrations on a fresh db), then in separate terminals/background: `npm run build && npm run start`, then `npm run test:e2e -- e2e/dj-login.spec.ts`.
Expected: PASS — confirms `/auth/callback` exchanges the code and middleware recognizes the session.

- [ ] **Step 3: Tear down**

Run: `supabase stop`

- [ ] **Step 4: Commit**

```bash
git add e2e/dj-login.spec.ts
git commit -m "test: add e2e coverage for DJ magic-link login"
```

---

### Task 4: CI workflow

**Files:**
- Create: `.github/workflows/e2e.yml`

- [ ] **Step 1: Write the workflow**

Triggers: `pull_request` and `push` to `main`. Steps, in order:
1. `actions/checkout@v4`
2. `actions/setup-node@v4` (node version matching `package.json`/`.nvmrc` if present, else `20`), with npm cache
3. `npm ci`
4. `npx playwright install --with-deps chromium`
5. `supabase/setup-cli@v1`
6. `supabase start`
7. Capture local Supabase env into `$GITHUB_ENV`: run `supabase status -o env >> "$GITHUB_ENV"` (provides `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` for the build/start steps)
8. `npm run build`
9. Start the app in the background (`npm run start &`) then block until ready with `npx wait-on http://localhost:3000` (bounded timeout, e.g. `--timeout 30000`) — this is the "stack not ready" guard from Review Focus
10. `npm run test:e2e`
11. `actions/upload-artifact@v4` for `playwright-report/`, `if: failure()`

- [ ] **Step 2: Add `wait-on` as a devDependency**

Run: `npm install -D wait-on`

- [ ] **Step 3: Commit**

```bash
git add .github/workflows/e2e.yml package.json package-lock.json
git commit -m "ci: add Playwright e2e workflow as the RC gate"
```
