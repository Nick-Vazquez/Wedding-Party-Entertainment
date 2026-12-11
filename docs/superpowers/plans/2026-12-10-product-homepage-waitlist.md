# Product Homepage + DJ Waitlist Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the stub `/` with a DJ-facing product page whose job is an early-access waitlist (reCAPTCHA v3 with v2 fallback), and gate DJ account creation on an approved waitlist row.

**Architecture:**
- `waitlist_signups` is written only by a server action using a service-role client. Pure modules (`schema`, `captcha`, `merge`) hold the business logic so vitest covers it without a network or DB.
- `/` prerenders as a static shell; the `?code=` banner is a client component reading `useSearchParams()` inside `<Suspense>`. Hero and full form share the email via a small React context.
- A Postgres "Before User Created" auth hook rejects signups whose email has no approved waitlist row. `/dj/login` moves to `ActionForm` so rejections show inline.

**Tech Stack:** Next 16.4 (App Router, `cacheComponents`), React 19, Tailwind 4, zod 4, Supabase (Postgres + Auth hooks), vitest, `pg` (already a devDependency).

**Spec:** `docs/superpowers/specs/2026-12-10-product-homepage-waitlist-design.md`

## Blockers

None. Two points to confirm during execution, neither blocks planning (details in the owning tasks):
- Whether the hook also fires for `auth.admin.createUser` (e2e seeding). Task 10 seeds an approved row before creating users, which is safe either way.
- Whether a single `api.js?render=<v3 key>` script can also render a v2 widget via `grecaptcha.render`. Task 7 has a fallback if it cannot.

## Verified external contracts (cited; the spec's text is consistent with these)

- Before User Created hook: https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook and https://supabase.com/docs/guides/auth/auth-hooks
  - Input `event jsonb`: `{ "metadata": { "uuid", "time", "name": "before-user-created", "ip_address" }, "user": { "id", "email", "phone", "app_metadata", "user_metadata", ... } }`. The user is not yet in `auth.users`.
  - Allow: return `'{}'::jsonb`. Reject: return `{"error": {"http_code": 403, "message": "..."}}` (any 4xx blocks; Postgres hooks default to 500 if `http_code` is omitted).
  - Postgres hooks run in a transaction with a 2 second limit.
  - Required: `grant execute on function ... to supabase_auth_admin; revoke execute ... from authenticated, anon, public;`. Tables the function reads need `grant select ... to supabase_auth_admin` (the docs' own example does `grant all on table ... to supabase_auth_admin`).
  - Local config: the repo's `supabase/config.jsonc` template shows `auth.hook.before_user_created = { enabled, uri: "pg-functions://postgres/<schema>/<function>" }` (commented out around line 338). Dashboard: Authentication > Hooks.
  - Not documented: whether the hook fires for OTP/magic-link signups (`signInWithOtp` with `shouldCreateUser` default true creates a user, so it should), and the exact error body the JS client sees. Task 12 verifies both manually against local Supabase and keys the friendly message off a constant.
- reCAPTCHA siteverify: https://developers.google.com/recaptcha/docs/verify and https://developers.google.com/recaptcha/docs/v3
  - POST `https://www.google.com/recaptcha/api/siteverify` with `secret`, `response`, optional `remoteip`. Response: `success`, `challenge_ts`, `hostname`, `error-codes`; v3 adds `score` (0.0 to 1.0) and `action`. Tokens live 2 minutes and verify once (`timeout-or-duplicate`).
  - v3 client: `api.js?render=<site key>`, then `grecaptcha.ready(() => grecaptcha.execute(key, { action }))`. Call `execute` on submit, not on load.
- reCAPTCHA v2 explicit render: https://developers.google.com/recaptcha/docs/display. `api.js?onload=cb&render=explicit`, then `grecaptcha.render(container, { sitekey, callback, 'expired-callback' })` returns a widget id; `grecaptcha.getResponse(id)`, `grecaptcha.reset(id)`.
- Next 16 (repo docs): `node_modules/next/dist/docs/01-app/02-guides/keeping-pages-static.md`, `scripts.md` (`next/script` strategies), `01-app/01-getting-started/16-proxy.md` (middleware is now called Proxy; out of scope to rename).

## Global Constraints

- Next.js 16 with `cacheComponents: true`. Read the relevant `node_modules/next/dist/docs/` page before using any Next API (AGENTS.md).
- Forms: server action + `useActionState` + zod. No Formik/Yup. Do not contort `ActionForm` for the waitlist.
- `waitlist_signups`: RLS enabled, no policies, `revoke all ... from anon, authenticated`. Only the service role writes.
- Email stored lowercased and trimmed. Re-signup upserts on `email`, never errors; only provided optional fields overwrite; `name` always updates; `updated_at` set in the payload (no trigger); `approved_at` is never written by the action.
- Option keys: `events_per_year` = `1-10|11-25|26-50|50+`; `event_types` = `wedding|corporate|private|school|mitzvah_quince|club|other`; `dj_software` = `serato|rekordbox|virtualdj|traktor|engine|djay|other`.
- Action result type: `{ status: 'ok' } | { status: 'error'; error: string; fieldErrors?: Record<string, string[]> } | { status: 'challenge' }`.
- Captcha: v3 action name `waitlist`, threshold `score >= 0.5`. v2 token present means verify with the v2 secret. Env: `NEXT_PUBLIC_RECAPTCHA_V3_SITE_KEY`, `RECAPTCHA_V3_SECRET_KEY`, `NEXT_PUBLIC_RECAPTCHA_V2_SITE_KEY`, `RECAPTCHA_V2_SECRET_KEY`. Missing keys: skip with a server warning when `NODE_ENV !== 'production'`; fail closed with a generic error in production.
- Honeypot filled: return `ok`, insert nothing.
- Hide the v3 badge; show "This site is protected by reCAPTCHA and the Google Privacy Policy and Terms of Service apply." with links under the form.
- Product name comes only from `lib/brand.ts` (`NEXT_PUBLIC_PRODUCT_NAME`, neutral placeholder fallback). No hard-coded product name anywhere else.
- No emails, no pricing copy, no admin UI. Page copy addresses DJs, not couples.
- `/` and `/site/demo` must prerender in `next build`.
- Rejected sign-in copy: "That email isn't approved yet." with a link to `/#waitlist`.
- Commits: one per task, do not push (repo memory: no unreviewed push/PR).

## Review Focus

- **Email differing only by case or whitespace (`  Foo@X.com`) on re-signup:** must hit the same row, not create a duplicate. Pinned in schema tests (normalization) and merge tests.
- **Re-signup with empty optional fields:** must not wipe earlier answers; `name` still updates. Pinned in `mergeSignup` tests.
- **A previously approved DJ re-submits the form:** `approved_at` must survive. Pinned in a `buildUpsertRow` test (no `approved_at` key) and the SQL-level check in Task 10.
- **v3 token expired or reused (`timeout-or-duplicate`) or wrong action:** returns `challenge`, not a hard error, so a real user can recover. Pinned in captcha decision tests.
- **Google siteverify unreachable or non-JSON:** treated as a failed verification (challenge for v3; error for v2), never as success. Pinned with a throwing mocked fetch.
- **Hook with a null or empty email (phone signups, anonymous):** hook must reject (or at minimum not error with a 500). Pinned in the SQL-level test.
- **`?code=` on `/` with a prerendered shell:** banner appears client-side without making the page dynamic. Pinned by the build check in Task 9.

## File Structure

Create:
- `lib/brand.ts`, `lib/brand.test.ts`
- `supabase/migrations/0062_waitlist_signups.sql`, `supabase/migrations/0063_waitlist_signup_gate.sql`
- `lib/waitlist/options.ts`, `schema.ts`, `schema.test.ts`, `captcha.ts`, `captcha.test.ts`, `merge.ts`, `merge.test.ts`
- `lib/supabase/adminClient.ts`
- `app/actions/joinWaitlist.ts` (server action; thin orchestration over the pure modules)
- `components/home/WaitlistProvider.tsx`, `useRecaptcha.ts`, `HeroEmailForm.tsx`, `WaitlistForm.tsx`
- `components/home/HomeHeader.tsx`, `Hero.tsx`, `Problem.tsx`, `GuestFeatures.tsx`, `HostFeatures.tsx`, `SitePreview.tsx`, `ThreeSteps.tsx`, `EarlyAccess.tsx`, `HomeFaq.tsx`, `HomeFooter.tsx`, `CodeBanner.tsx`
- `lib/home/content.ts` (all section copy as data)
- `supabase/tests/waitlistGate.test.ts` (SQL-level, gated on a DB URL)

Modify: `app/globals.css`, `app/page.tsx`, `app/layout.tsx`, `app/dj/login/page.tsx`, `components/site/SiteFooter.tsx`, `supabase/config.jsonc`, `e2e/helpers/seed.ts`, `e2e/dj-login.spec.ts`, `.env.example` if one exists (none today; document env in the rollout section instead).

## Parallelism map

Run order is by phase; tasks in one phase touch disjoint files and can go to parallel subagents.

| Phase | Tasks | Notes |
|---|---|---|
| 1 | 1, 2, 3, 4 | Disjoint files; all independent. |
| 2 | 5 (needs 3, 4), 6, 8, 9a, 9b (need 1) | Task 6 (recaptcha hook) and 8 (CSS) have no deps; 9a/9b are section components with no form deps. All file-disjoint (9b appends to its own content file when parallel). |
| 4 | 7 (needs 5 and 6) | Form components. |
| 5 | 10 (needs 7, 9a, 9b) | Page assembly. Serial. |
| 6 | 11 (needs 2), 13 (needs 1) | File-disjoint with each other and with 10; may run alongside phase 3 to 5 work. |
| 6b | 12 (needs 11) | Serial after 11 (shares `e2e/dj-login.spec.ts`). |
| 7 | 14 | Final verification, serial. |

Hero (9a) needs `HeroEmailForm` and the waitlist form (Task 7); to keep 9a independent it renders a slot prop (`emailSlot: ReactNode`) that Task 10 fills.

---

### Task 1: Brand config

**Files:**
- Create: `lib/brand.ts`, `lib/brand.test.ts`

**Interfaces:**
- Produces: `export const PRODUCT_NAME: string`, `export const PRODUCT_TAGLINE: string`, `export function getBrand(env?: NodeJS.ProcessEnv): { name: string; tagline: string }`.

- [ ] **Step 1: Failing test** in `lib/brand.test.ts`: `getBrand({})` returns `{ name: 'Your DJ Platform', tagline: 'Run the night from your phone.' }` (placeholder values; owner overrides via env); `getBrand({ NEXT_PUBLIC_PRODUCT_NAME: ' Acme ' }).name === 'Acme'` (trimmed); empty or whitespace string falls back to the placeholder.
- [ ] **Step 2: Run** `npx vitest run lib/brand.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `lib/brand.ts`. `PRODUCT_NAME` / `PRODUCT_TAGLINE` are `getBrand(process.env)` results. Reference `process.env.NEXT_PUBLIC_PRODUCT_NAME` literally somewhere reachable so Next inlines it for client components (dynamic `env[...]` access is not inlined): default parameter must be `{ NEXT_PUBLIC_PRODUCT_NAME: process.env.NEXT_PUBLIC_PRODUCT_NAME, NEXT_PUBLIC_PRODUCT_TAGLINE: process.env.NEXT_PUBLIC_PRODUCT_TAGLINE }`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(brand): configurable product name`.

### Task 2: Migration 0062 (waitlist table)

**Files:**
- Create: `supabase/migrations/0062_waitlist_signups.sql`

**Interfaces:**
- Produces: table `public.waitlist_signups` with the columns in the spec's Data section plus `approved_at timestamptz null`.

- [ ] **Step 1: Write the migration**, mirroring 0025 (comment header, RLS) and 0034 (explicit grants). Key content:
  - `email text not null`, `unique (email)`, plus `check (email = lower(btrim(email)))` so the DB enforces normalization.
  - `events_per_year text check (events_per_year in ('1-10','11-25','26-50','50+'))`.
  - `captcha text not null check (captcha in ('v2','v3'))`.
  - `alter table waitlist_signups enable row level security;` with no policies.
  - `revoke all on waitlist_signups from anon, authenticated;` then `grant select, insert, update, delete on waitlist_signups to service_role;`.
- [ ] **Step 2: Apply locally**: `npx supabase db reset` (or `npx supabase migration up` if a stack is running). Expected: no error.
- [ ] **Step 3: Verify privileges**: `psql "$SUPABASE_DB_URL" -c "select has_table_privilege('anon','waitlist_signups','select'), has_table_privilege('service_role','waitlist_signups','insert');"` Expected: `f | t`. (Local default URL `postgresql://postgres:postgres@127.0.0.1:54322/postgres`.)
- [ ] **Step 4: Commit** `feat(db): waitlist_signups table`.

### Task 3: Option keys and zod schema

**Files:**
- Create: `lib/waitlist/options.ts`, `lib/waitlist/schema.ts`, `lib/waitlist/schema.test.ts`

**Interfaces:**
- Produces:
  - `options.ts`: `EVENTS_PER_YEAR`, `EVENT_TYPES`, `DJ_SOFTWARE` as `{ key, label }[]` consts (labels from the spec), and key tuples for zod.
  - `schema.ts`: `waitlistSchema`, `type WaitlistInput = z.infer<typeof waitlistSchema>` (`email: string` normalized, `name: string`, `eventsPerYear?: string`, `eventTypes: string[]`, `djSoftware: string[]`), `parseWaitlistForm(formData: FormData): { ok: true; data: WaitlistInput } | { ok: false; fieldErrors: Record<string, string[]> }`.

- [ ] **Step 1: Failing tests** (`schema.test.ts`): valid minimal (email+name) parses with empty arrays and undefined `eventsPerYear`; `'  Foo@Example.COM '` normalizes to `foo@example.com`; invalid email returns `fieldErrors.email`; blank/whitespace name returns `fieldErrors.name`; `eventsPerYear: '5'` rejected; unknown `eventTypes` key rejected; duplicate keys deduped; `parseWaitlistForm` reads multi-value `eventTypes` via `formData.getAll`, treats empty `eventsPerYear` string as undefined.
- [ ] **Step 2: Run** `npx vitest run lib/waitlist/schema.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** both files. zod 4: `z.string().trim().toLowerCase().pipe(z.email())` for email. The same schema is imported by the client form for inline validation.
- [ ] **Step 4: Run** the test. Expected: PASS.
- [ ] **Step 5: Commit** `feat(waitlist): schema and option keys`.

### Task 4: Captcha verifier and decision logic

**Files:**
- Create: `lib/waitlist/captcha.ts`, `lib/waitlist/captcha.test.ts`

**Interfaces:**
- Produces:
  - `type SiteverifyResult = { success: boolean; score?: number; action?: string; hostname?: string; errorCodes: string[] }`
  - `verifyToken(token: string, secret: string, fetchImpl?: typeof fetch): Promise<SiteverifyResult>` (POST form-encoded; any thrown error, non-OK status or non-JSON body returns `{ success: false, errorCodes: ['verify-failed'] }`).
  - `type CaptchaKeys = { v3Secret?: string; v2Secret?: string }`
  - `type CaptchaOutcome = { kind: 'admit'; captcha: 'v2' | 'v3'; score: number | null } | { kind: 'skipped' } | { kind: 'challenge' } | { kind: 'reject' } | { kind: 'misconfigured' }`
  - `checkCaptcha(input: { v3Token?: string; v2Token?: string; keys: CaptchaKeys; isProduction: boolean; fetchImpl?: typeof fetch }): Promise<CaptchaOutcome>`

- [ ] **Step 1: Failing tests** with a mocked fetch returning canned siteverify JSON:
  - v3 `success`, `action: 'waitlist'`, `score: 0.9` returns admit v3 with score 0.9.
  - score `0.5` admits (boundary); `0.49` returns challenge.
  - v3 wrong action returns challenge; v3 `success:false` with `timeout-or-duplicate` returns challenge.
  - fetch throws returns challenge for v3.
  - v2 token present: verified with `v2Secret` (assert the request body carries the v2 secret, and v3 is not called); success admits v2 with score null; failure returns reject.
  - Missing keys and `isProduction: false` returns skipped; `isProduction: true` returns misconfigured.
  - No tokens at all with keys present returns challenge (client forgot to run v3).
- [ ] **Step 2: Run** `npx vitest run lib/waitlist/captcha.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Constants `V3_ACTION = 'waitlist'`, `V3_MIN_SCORE = 0.5` exported. Dev-skip applies only when the secret needed for the path taken is absent. Do not log tokens.
- [ ] **Step 4: Run** the test. Expected: PASS.
- [ ] **Step 5: Commit** `feat(waitlist): captcha verification and decision`.

### Task 5: Merge semantics, admin client, server action

**Files:**
- Create: `lib/waitlist/merge.ts`, `lib/waitlist/merge.test.ts`, `lib/supabase/adminClient.ts`, `app/actions/joinWaitlist.ts`

**Interfaces:**
- Consumes: `parseWaitlistForm`/`WaitlistInput` (Task 3), `checkCaptcha` (Task 4).
- Produces:
  - `merge.ts`: `type ExistingSignup = { events_per_year: string | null; event_types: string[]; dj_software: string[] } | null`; `buildUpsertRow(input: WaitlistInput, existing: ExistingSignup, admit: { captcha: 'v2' | 'v3'; score: number | null }, now: Date): Record<string, unknown>`. Rules: `name` always from input; `events_per_year` = input's if provided else existing's; arrays = input's if non-empty else existing's; sets `captcha`, `captcha_score`, `updated_at: now.toISOString()`; never includes `approved_at` or `created_at`.
  - `adminClient.ts`: `import 'server-only'`; `export function createAdminClient()` using `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SECRET_KEY` (throws `Missing SUPABASE_SECRET_KEY`), `auth: { persistSession: false, autoRefreshToken: false }`. Add it beside `getSupabaseEnv`'s style; do not touch `env.ts`.
  - `joinWaitlist.ts`: `'use server'`; `export type WaitlistState = ...` (the Global Constraints union) and `export async function joinWaitlist(prev: WaitlistState | null, formData: FormData): Promise<WaitlistState>`.

- [ ] **Step 1: Failing tests** (`merge.test.ts`): new signup (existing null) maps fields to snake_case columns; re-signup with empty arrays and no `eventsPerYear` keeps existing values; re-signup with provided values replaces them; `name` always updates; output has no `approved_at` key; v2 admit stores `captcha_score: null`.
- [ ] **Step 2: Run** `npx vitest run lib/waitlist/merge.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `buildUpsertRow`.**
- [ ] **Step 4: Run** the test. Expected: PASS.
- [ ] **Step 5: Implement `createAdminClient`** and **`joinWaitlist`** in the order the spec lists: honeypot (field name `website`, filled returns `{ status: 'ok' }`), parse (error returns `{ status: 'error', error: 'Please fix the highlighted fields.', fieldErrors }`), `checkCaptcha` with `isProduction: process.env.NODE_ENV === 'production'` and keys from env (`challenge` returns `{status:'challenge'}`; `reject`, `misconfigured` return generic error; `skipped` logs `console.warn` and proceeds with `captcha: 'v3'`, score null), select existing row by email via admin client, `upsert(buildUpsertRow(...), { onConflict: 'email' })`. DB error: `console.error` and return `'Something went wrong. Please try again.'`. Form field names: `email,name,eventsPerYear,eventTypes(multi),djSoftware(multi),website,v3Token,v2Token`.
- [ ] **Step 6: Verify** `npx tsc --noEmit && npx vitest run lib/waitlist`. Expected: clean, PASS.
- [ ] **Step 7: Commit** `feat(waitlist): joinWaitlist server action`.

Coverage note: the select-then-upsert race (two simultaneous submits) is accepted for MVP (spec: no rate limiting). The action itself is thin orchestration; its decisions are covered by Task 3/4/5 pure tests.

### Task 6: reCAPTCHA client hook

**Files:**
- Create: `components/home/useRecaptcha.ts`

**Interfaces:**
- Produces (`'use client'`): `useRecaptcha(): { arm(): void; getV3Token(): Promise<string | null>; renderV2(container: HTMLElement, onToken: (t: string | null) => void): void; resetV2(): void; v3Enabled: boolean }`. `arm()` is called on first focus of either waitlist input and injects the script once.

- [ ] **Step 1: Read** `node_modules/next/dist/docs/01-app/02-guides/scripts.md` and `components/script` API. Decide: a manual `document.createElement('script')` loader on `arm()` is the simplest way to get focus-triggered loading; `next/script` with `lazyOnload` is the alternative and is acceptable if you render `<Script>` from `WaitlistProvider` only after `arm()` flips state. Either way the script is loaded only on `/`.
- [ ] **Step 2: Implement.** Script URL `https://www.google.com/recaptcha/api.js?render=<NEXT_PUBLIC_RECAPTCHA_V3_SITE_KEY>`. `getV3Token` does `grecaptcha.ready(() => grecaptcha.execute(key, { action: 'waitlist' }))` and resolves null when keys are absent (dev bypass) or on error. `renderV2` calls `grecaptcha.render(container, { sitekey: V2_KEY, callback, 'expired-callback' })` and keeps the widget id for `resetV2`. Guard the global with a minimal local `declare` type, no `any`.
- [ ] **Step 3: Known risk to check manually once real keys exist** (not unit-testable): loading `api.js?render=<v3 key>` and then calling `grecaptcha.render` for a v2 key is the commonly used single-script setup. If it fails, fall back to loading a second script `api.js?onload=__rcV2&render=explicit` only when the first `challenge` arrives.
- [ ] **Step 4: Verify** `npx tsc --noEmit && npm run lint -- components/home`. Expected: clean.
- [ ] **Step 5: Commit** `feat(home): recaptcha client hook`.

### Task 7: Waitlist form components

**Files:**
- Create: `components/home/WaitlistProvider.tsx`, `components/home/HeroEmailForm.tsx`, `components/home/WaitlistForm.tsx`

**Interfaces:**
- Consumes: `joinWaitlist`, `WaitlistState` (Task 5), `useRecaptcha` (Task 6), `waitlistSchema` and option lists (Task 3), `PRODUCT_NAME` is not needed here.
- Produces:
  - `WaitlistProvider({ children })` (client): context `{ email, setEmail, focusNameNonce }`.
  - `HeroEmailForm()`: email input + "Get early access". Submit does not post: `preventDefault`, validate email with the zod email rule, set shared email, `document.getElementById('waitlist')?.scrollIntoView({ behavior: 'smooth' })`, focus `#waitlist-name`.
  - `WaitlistForm()`: the full form (`id="waitlist"` on its wrapping section is provided by Task 10; the form itself has the field ids).

- [ ] **Step 1: Implement `WaitlistForm`** with `useActionState(joinWaitlist, null)`:
  - Fields: email (controlled from context), name (`id="waitlist-name"`), events/year radio pills, event types and DJ software multi-select chips (checkboxes styled as chips; visually pill buttons but real `<input type="checkbox" name="eventTypes" value=...>` so the form posts them), honeypot `website` (visually hidden, `tabIndex={-1}`, `autoComplete="off"`, `aria-hidden`), captcha text with Google Privacy Policy / Terms links, submit via `SubmitButton` from `components/ActionForm.tsx` (reuse; it only needs `useFormStatus`).
  - Submit wrapper: before dispatching, `await getV3Token()` and set hidden `v3Token`; if state is `challenge` and a `v2Token` exists, include it. Use a `form action` wrapper function that appends tokens to the `FormData` then calls the `formAction` from `useActionState`. Form values must survive the `challenge` round trip (React 19 resets uncontrolled form values after an action, so keep field values in state, or pass them back as `defaultValue`s from component state).
  - `status === 'challenge'`: render a container div and call `renderV2` in an effect; show "Please confirm you're not a robot, then submit again."; the v2 token feeds a hidden `v2Token` input; call `resetV2` after each submit.
  - `status === 'error'`: show `error` in `role="alert"`; show `fieldErrors` under their inputs.
  - `status === 'ok'`: replace the form with a thank-you (`role="status"`).
  - First focus on email or name calls `arm()`. The v3 badge is hidden via CSS (Task 8 adds `.grecaptcha-badge { visibility: hidden }` under `.product-theme`; note the badge is appended to `body`, so the rule must be global, not scoped; put it in Task 8's CSS as a plain selector).
- [ ] **Step 2: Implement `WaitlistProvider` and `HeroEmailForm`** as above.
- [ ] **Step 3: Logic that deserves a unit test**: extract any non-trivial pure helper (e.g. `appendTokens(formData, tokens)`) into the component file's neighbour only if you add one; otherwise the logic lives in Tasks 3 to 5's tested modules. Do not add a DOM test environment (vitest runs `node` here).
- [ ] **Step 4: Verify** `npx tsc --noEmit && npm run lint`. Expected: clean. Manual check happens in Task 14.
- [ ] **Step 5: Commit** `feat(home): waitlist forms`.

### Task 8: `.product-theme`

**Files:**
- Modify: `app/globals.css` (add after `.site-theme`, ~line 122)

- [ ] **Step 1: Add** a `.product-theme` block overriding the same token set as `.site-theme` (`--background`, `--foreground`, `--card`, `--primary`, `--muted`, `--border`, `--input`, `--ring`, etc.) with a cooler, more technical palette: near-black blue background (hue about 250), a cyan or electric-blue `--primary` (no warm gold, so it does not read as a client site; per product notes, no accent-color flourishes beyond this one `--primary`), `--font-display: var(--font-geist-mono)` for headings eyebrows. Also add the global `.grecaptcha-badge { visibility: hidden; }` rule (outside the scope; the badge mounts on `body`).
- [ ] **Step 2: Verify** `npx next build` later in Task 14; for now `npm run lint`. Expected: clean.
- [ ] **Step 3: Commit** `feat(home): product theme`.

### Task 9a: Page sections, part 1 (header, hero, problem, guests, hosts)

**Files:**
- Create: `lib/home/content.ts`, `components/home/HomeHeader.tsx`, `Hero.tsx`, `Problem.tsx`, `GuestFeatures.tsx`, `HostFeatures.tsx`

**Interfaces:**
- Consumes: `PRODUCT_NAME` (Task 1), `GuestScreen`, `PhoneFrame` from `components/site/GuestScreens.tsx`, `GuestFeatureKey` from `lib/site/siteContent.ts`.
- Produces: server components. `Hero({ emailSlot }: { emailSlot: ReactNode })`. `HomeHeader()` has "Join the waitlist" anchor to `#waitlist`. `content.ts` exports one typed const per section (copy for sections 3 to 9 lives here; Task 9b appends its own exports in a separate file section marked by comment to avoid merge conflicts: 9a owns `problem`, `guestFeatures`, `hostFeatures`, `hero`; 9b owns `sitePreview`, `steps`, `earlyAccess`, `faq`).

- [ ] **Step 1: Implement** spec sections 1 to 5. Hero headline "The DJ their guests talk about." and sub "Trivia, requests and a recap, run from your phone. Guests just scan." (spec examples). Hero mockup: a guest `PhoneFrame` + a small static DJ queue card (CSS only). Guest features: the 5 keys using `<GuestScreen kind=... />`. Host features: one-tap accept into Spotify queue, planning questionnaire, big-screen display, your branding on every guest screen, post-event recap.
- [ ] **Step 2: Verify** `npx tsc --noEmit && npm run lint`. Expected: clean.
- [ ] **Step 3: Commit** `feat(home): hero and feature sections`.

### Task 9b: Page sections, part 2 (site preview, steps, early access, FAQ, footer)

**Files:**
- Create: `components/home/SitePreview.tsx`, `ThreeSteps.tsx`, `EarlyAccess.tsx`, `HomeFaq.tsx`, `HomeFooter.tsx`; append exports to `lib/home/content.ts` (coordinate: if run in parallel with 9a, 9b instead creates `lib/home/content2.ts`; merge into one file in Task 10 only if desired).

**Interfaces:**
- Produces: server components. `HomeFooter()` shows `PRODUCT_NAME` and a link to `/dj/login`. `SitePreview()` links to `/site/demo`.

- [ ] **Step 1: Implement** spec sections 6 to 9 and 11. FAQ covers: guests need no app; Spotify needed for queueing today; DJ software integration not yet (on the roadmap); data is yours. No pricing. Early-access section: "we're building this with DJs", next: your own domain, DJ software integration.
- [ ] **Step 2: Verify** `npx tsc --noEmit && npm run lint`. Expected: clean.
- [ ] **Step 3: Commit** `feat(home): preview, steps, FAQ, footer`.

### Task 10: Page assembly with `?code=` banner

**Files:**
- Create: `components/home/CodeBanner.tsx`
- Modify: `app/page.tsx`

**Interfaces:**
- Consumes: Tasks 7, 9a, 9b components.

- [ ] **Step 1: Read** `node_modules/next/dist/docs/01-app/02-guides/keeping-pages-static.md` and the `useSearchParams` section under cache components.
- [ ] **Step 2: Implement `CodeBanner`** (`'use client'`): `useSearchParams().get('code')`; renders the existing alert unchanged (`role="alert"`, "Sign-in didn't go through. Please <a href="/dj/login">try the magic link again</a>.").
- [ ] **Step 3: Rewrite `app/page.tsx`** as a non-async server component: `<div className="product-theme ...">`, `<Suspense fallback={null}><CodeBanner /></Suspense>` above the hero, `WaitlistProvider` wrapping `Hero emailSlot={<HeroEmailForm />}` and the `<section id="waitlist"><WaitlistForm /></section>`, other sections in spec order. Remove `searchParams` and `export const instant = false`. Export `metadata` only if it differs from the root (leave to Task 13).
- [ ] **Step 4: Verify prerender**: `npx next build`. Expected: build passes and the route table marks `/` as static/prerendered (`○` or partial prerender, not `ƒ`). If `/` is still dynamic or the build errors about uncached data, restore `export const instant = false` (spec says keep it only if the build requires it) and record that in the commit message.
- [ ] **Step 5: Manual check**: `npm run dev`, open `/` and `/?code=abc`; banner appears only with `code`.
- [ ] **Step 6: Commit** `feat(home): assemble product homepage`.

### Task 11: Auth hook migration and local config

**Files:**
- Create: `supabase/migrations/0063_waitlist_signup_gate.sql`, `supabase/tests/waitlistGate.test.ts`
- Modify: `supabase/config.jsonc` (~lines 338-349), `e2e/helpers/seed.ts`, `e2e/dj-login.spec.ts`

**Interfaces:**
- Produces: `public.hook_require_approved_waitlist(event jsonb) returns jsonb`. Rejection message constant (also used by Task 12): `Email is not approved for early access`.

- [ ] **Step 1: Failing SQL-level test** `supabase/tests/waitlistGate.test.ts`. The repo has no DB tests today (only `scripts/deployTargets.test.ts` and pure unit tests), but `pg` is already a devDependency (`scripts/seedEvent.ts`, `e2e/helpers/seed.ts` talk to local Supabase). Use `describe.skipIf(!process.env.SUPABASE_DB_URL)` so `npm test` stays green without a local stack; default local URL is `postgresql://postgres:postgres@127.0.0.1:54322/postgres`. Each test runs inside a rolled-back transaction, calling `select public.hook_require_approved_waitlist($1::jsonb)` with `{"user":{"email":...}}`:
  - approved row, email differs by case: returns `{}`.
  - row with `approved_at` null: returns `error.http_code = 403`, message equals the constant.
  - no row: same rejection.
  - `user.email` null or missing: rejection, not an exception.
  - as `supabase_auth_admin` (`set local role supabase_auth_admin`): function executable and table readable; as `anon`: `permission denied` for execute.
  - Re-signup preserves approval: update `approved_at`, then run the Task 5 upsert shape (`insert ... on conflict (email) do update set name = excluded.name, updated_at = excluded.updated_at`) and assert `approved_at` still set.
- [ ] **Step 2: Run** `SUPABASE_DB_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npx vitest run supabase/tests/waitlistGate.test.ts`. Expected: FAIL (function missing).
- [ ] **Step 3: Write migration 0063**: `create or replace function public.hook_require_approved_waitlist(event jsonb) returns jsonb language plpgsql stable` (not security definer; reads as `supabase_auth_admin`); lowercases `event->'user'->>'email'`; `exists (select 1 from waitlist_signups where email = ... and approved_at is not null)` returns `'{}'::jsonb`, else `jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', '<constant>'))`. Then `grant execute on function ... to supabase_auth_admin; revoke execute on function ... from authenticated, anon, public;` and `grant select on waitlist_signups to supabase_auth_admin;` (+ `grant usage on schema public to supabase_auth_admin;` if not already present).
- [ ] **Step 4: Enable the hook** in `supabase/config.jsonc` by uncommenting and editing the template block to `"hook": { "before_user_created": { "enabled": true, "uri": "pg-functions://postgres/public/hook_require_approved_waitlist" } }`. Keep the `custom_access_token` example commented. Restart: `npx supabase stop && npx supabase start`.
- [ ] **Step 5: Run** the Step 2 command. Expected: PASS.
- [ ] **Step 6: Keep e2e working.** `e2e/dj-login.spec.ts` logs in with a fresh email, which the hook now rejects. Add `approveEmail(email: string)` to `e2e/helpers/seed.ts` (service client upsert into `waitlist_signups` with `name: 'e2e'`, `captcha: 'v3'`, `approved_at: now`) and call it in `dj-login.spec.ts` before filling the form. Call it in `seedEvent()` before `auth.admin.createUser` too (unknown whether the hook fires for admin-created users; seeding first is harmless either way). Teardown deletes the waitlist row.
- [ ] **Step 7: Verify** `npx playwright test e2e/dj-login.spec.ts` (local stack + dev server running as the repo's playwright config expects). Expected: PASS.
- [ ] **Step 8: Commit** `feat(auth): gate signup on approved waitlist`.

### Task 12: `/dj/login` on ActionForm with friendly rejection

**Files:**
- Modify: `app/dj/login/page.tsx`, `e2e/dj-login.spec.ts` (add a rejection test)

**Interfaces:**
- Consumes: `ActionForm`, `ActionResult`, `SubmitButton` (`components/ActionForm.tsx`); the rejection message constant from Task 11.

- [ ] **Step 1: Failing e2e**: unapproved fresh email, submit, expect an alert containing "That email isn't approved yet." and a link whose `href` ends with `/#waitlist`; assert no magic-link email arrives is unnecessary.
- [ ] **Step 2: Implement.** The server action returns `ActionResult` instead of throwing: `{ error: ... }` on failure. `ActionResult.error` is plain text, so to render a link: export a small client wrapper or, simpler, have the page render the static help line "Not on the list yet? <a href="/#waitlist">Join the waitlist</a>" permanently under the form, and make the error text "That email isn't approved yet." Map the error by checking `error.message` (and `error.status` of 4xx) against the Task 11 constant; fall back to `error.message` for other failures. Keep `emailRedirectTo` logic unchanged. Success returns `{ message: 'Check your email for the magic link.' }`.
- [ ] **Step 3: Manual check of the unverified contract** (Blockers section): against local Supabase, submit an unapproved email and log `error.message` and `error.status` once; adjust the matcher to the real shape. Remove the log.
- [ ] **Step 4: Verify** `npx playwright test e2e/dj-login.spec.ts`. Expected: both tests PASS (the approved-flow test selector `getByRole('button', { name: 'Send magic link' })` must still match).
- [ ] **Step 5: Commit** `feat(auth): inline login errors and waitlist link`.

### Task 13: Brand in footer and root metadata

**Files:**
- Modify: `components/site/SiteFooter.tsx` (the "Guest experience powered by Jerome Connect" line), `app/layout.tsx` (metadata)

- [ ] **Step 1: Change** the footer line to `Guest experience powered by {PRODUCT_NAME}` (import from `@/lib/brand`; the component stays a server component). Root metadata: `title: PRODUCT_NAME`, `description: PRODUCT_TAGLINE`. Other pages that export their own metadata are unaffected. Grep for any remaining literal: `grep -rn "DJ Live Trivia\|Jerome Connect" app components lib` and fix user-facing hits that are the product name (leave code comments and the repo name alone).
- [ ] **Step 2: Verify** `npx tsc --noEmit && npm run lint`. Expected: clean.
- [ ] **Step 3: Commit** `feat(brand): use configurable product name in footer and metadata`.

### Task 14: Final verification

- [ ] **Step 1:** `npm run lint`. Expected: no errors.
- [ ] **Step 2:** `npm test` (and with `SUPABASE_DB_URL` set, once, to include the SQL-level tests). Expected: all PASS.
- [ ] **Step 3:** `npx next build`. Expected: succeeds; `/` and `/site/demo` listed as prerendered.
- [ ] **Step 4: Manual dev pass** (`npm run dev`, no captcha keys): hero email carries into the full form and focuses Name; submit with name inserts a row (check Supabase Studio); resubmit with only a different name keeps earlier optional answers; fill honeypot via devtools and confirm no row; `/dj/login` unapproved email shows the rejection; set `approved_at` in Studio and confirm the magic link sends.
- [ ] **Step 5: Manual check with real keys (staging or local with test keys)**: v3 happy path; force `challenge` (use Google's low-score test or temporarily set threshold to 1.1) and confirm the v2 checkbox appears with values preserved and the second submit succeeds.
- [ ] **Step 6:** `git status` clean except intended files; do not push.

---

## Owner setup / rollout

Order: **env vars, then migrations, then enable the hook, then deploy.**

1. **reCAPTCHA keys** (https://www.google.com/recaptcha/admin): create two keys, since type is fixed per key: one **v3**, one **v2 "I'm not a robot" checkbox**. Register domains on both: `localhost`, the production domain, and the Vercel preview domain if previews must exercise captcha.
2. **Env vars** (Vercel, and `.env.local` for local):
   - `NEXT_PUBLIC_PRODUCT_NAME` (and optionally `NEXT_PUBLIC_PRODUCT_TAGLINE`)
   - `SUPABASE_SECRET_KEY` (secret; server only). Same name local e2e already uses; add it to the Vercel project env so the waitlist action can write.
   - `NEXT_PUBLIC_RECAPTCHA_V3_SITE_KEY`, `RECAPTCHA_V3_SECRET_KEY`, `NEXT_PUBLIC_RECAPTCHA_V2_SITE_KEY`, `RECAPTCHA_V2_SECRET_KEY`
   - Production without the captcha vars fails closed (waitlist unusable); dev without them skips captcha.
3. **Migrations:** apply 0062 and 0063 to the cloud project (`npx supabase db push` or your usual path). Existing DJs are unaffected (hook fires only on new user creation).
4. **Enable the hook** in the Supabase dashboard: Authentication > Hooks > Before User Created > Postgres function > schema `public`, function `hook_require_approved_waitlist`. Do this before deploy so the site's login form and the gate go live together. (`supabase/config.jsonc` covers local only.)
5. **Deploy.**
6. **Approve a DJ** (SQL editor or table editor):
   ```sql
   update waitlist_signups set approved_at = now() where lower(email) = lower('dj@example.com');
   ```
   A DJ who has not joined the waitlist can be pre-approved by inserting a row (`email` lowercase, `name`, `captcha`) with `approved_at = now()`. Revoke before they first sign in with `set approved_at = null`; once the account exists, revoking has no effect on sign-in.
7. Remember Spotify dev mode caps connected DJs at 5; approve accordingly.
