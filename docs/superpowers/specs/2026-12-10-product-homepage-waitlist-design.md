# Product homepage + DJ waitlist — design

## Intent and why
`/` is currently a bare "DJ Live Trivia" stub. Replace it with the product's own marketing
page, aimed at working DJs, whose single job is to get them onto an early-access waitlist.
The product is an early MVP (README) and Spotify development mode caps us at 5 connected DJs
(roadmap: hard trigger to swap catalog before a 6th DJ), so we collect interest instead of
opening self-serve signup. The waitlist data is used to decide who gets onboarded first and
whom to call for feedback.

Per-DJ couple-facing sites stay at `/site/[slug]` (built in
`2026-12-10-dj-marketing-site-design.md`). Later, white-label domains will rewrite the DJ's host
to `/site/[slug]` in Proxy; the platform host keeps serving this page at `/`.

## Goals
- A DJ understands in one scroll: what their guests get, what they get, that they also get a
  client-facing site, and that it's early access.
- Join the waitlist with minimal friction (progressive profiling).
- Bot-resistant without losing real leads on low-reputation networks (venue/hotel wifi).
- Signup data is queryable for prioritization.

## Non-goals
- No emails of any kind (no confirmation, no admin notification) — added later.
- No newsletter/email-provider integration.
- No admin UI for the list; read it in the Supabase dashboard.
- No pricing.

## Anti-goals
- A wide-open "Sign up" that lets DJs connect Spotify past the 5-user cap.
- Waitlist rows writable by anyone holding the public anon key (bypasses the captcha).
- Copy aimed at couples — this page talks to DJs.

## Constraints
- Next.js 16 App Router with `cacheComponents: true`; read `node_modules/next/dist/docs/` before
  using Next APIs. React 19, Tailwind 4, shadcn/ui (Base UI), zod 4.
- Keep the existing auth-misredirect behavior of `app/page.tsx`: a stray `?code=` on `/` shows
  the "Sign-in didn't go through… try the magic link again" alert. The page must still render
  statically otherwise (put the searchParams read behind a Suspense boundary or a small client
  component so the rest prerenders).
- Forms use the existing pattern: server action + `useActionState` + zod. No Formik/Yup.
  `components/ActionForm.tsx`'s `ActionResult` (`{error, message}`) can't express "needs
  checkbox challenge", so the waitlist gets its own client form component on the same pattern;
  don't contort ActionForm.

## Approaches (decided)
1. **Supabase table + server action (chosen).** Owns the data, real columns for filtering, fits
   the stack.
2. Email-service API (ConvertKit/Loops) — rejected: out of scope, awkward custom fields.
3. Hosted form embed (Tally/Typeform) — rejected by the user: no third-party forms.

## Data
Migration `supabase/migrations/0062_waitlist_signups.sql` (next free number after 0061):

```
waitlist_signups
  id               uuid pk default gen_random_uuid()
  email            text not null           -- stored lowercased + trimmed
  name             text not null
  events_per_year  text null  check in ('1-10','11-25','26-50','50+')
  event_types      text[] not null default '{}'  -- subset of the event-type keys
  dj_software      text[] not null default '{}'  -- subset of the software keys
  captcha          text not null           -- 'v3' | 'v2' : which check admitted it
  captcha_score    real null               -- v3 score, null when v2 admitted it
  created_at       timestamptz default now()
  updated_at       timestamptz default now()
  unique (email)
```
- RLS enabled, **no policies**, no grants to anon/authenticated. Only the service role writes.
- Re-signup with the same email upserts (updates name/fields, bumps `updated_at`), never errors.

Option keys (labels in UI):
- events_per_year: `1-10`, `11-25`, `26-50`, `50+`
- event_types: `wedding` Weddings, `corporate` Corporate, `private` Private parties,
  `school` School & prom, `mitzvah_quince` Mitzvahs & quinceañeras, `club` Bars & clubs,
  `other` Other
- dj_software: `serato` Serato, `rekordbox` rekordbox, `virtualdj` Virtual DJ, `traktor`
  Traktor, `engine` Engine DJ, `djay` djay, `other` Other

## Server
- `lib/supabase/adminClient.ts`: `import 'server-only'`; creates a supabase-js client with
  `SUPABASE_SECRET_KEY` (already used by e2e; now also needed by the app at runtime), no session persistence. Used only by the
  waitlist action.
- `lib/waitlist/schema.ts`: one zod schema shared by client and server (email required + valid,
  name required, others optional and constrained to the keys above).
- `lib/waitlist/captcha.ts`: verifies a token against Google's siteverify
  (`https://www.google.com/recaptcha/api/siteverify`), pure and testable with injected `fetch`.
- Server action `joinWaitlist(prev, formData)` returns
  `{ status: 'ok' } | { status: 'error', error, fieldErrors? } | { status: 'challenge' }`:
  1. Honeypot field filled → return `ok` silently, insert nothing.
  2. zod-parse; on failure return field errors.
  3. If a `v2Token` is present: verify with the v2 secret; success → upsert with
     `captcha='v2'`.
  4. Else verify `v3Token` with the v3 secret; require `success`, `action === 'waitlist'`.
     `score >= 0.5` → upsert with `captcha='v3'`, score stored. Below 0.5, or v3 failed
     verification → return `challenge`.
  5. Upsert via admin client; DB error → generic error message (log server-side).

## reCAPTCHA
- v3 runs invisibly on submit; when the server answers `challenge`, the form renders a v2
  "I'm not a robot" checkbox in place and the user submits again (form values kept).
- v3 and v2 need **separate key pairs** (key type is fixed per key). Env:
  `NEXT_PUBLIC_RECAPTCHA_V3_SITE_KEY`, `RECAPTCHA_V3_SECRET_KEY`,
  `NEXT_PUBLIC_RECAPTCHA_V2_SITE_KEY`, `RECAPTCHA_V2_SECRET_KEY`.
- Scripts load only on the homepage, lazily (on first focus of either waitlist form or via
  `next/script` `lazyOnload`) so they don't hurt page load.
- Hide the floating v3 badge and show Google's required text under the form instead
  ("This site is protected by reCAPTCHA and the Google Privacy Policy and Terms of Service
  apply." with links).
- Dev without keys: captcha is skipped with a server warning (`NODE_ENV !== 'production'`
  only). Production without keys fails closed with a generic error.

## Page
`app/page.tsx`, own scoped theme class (e.g. `.product-theme` in globals.css): dark like the
DJ site but cooler/more technical so DJs read it as the product, not a client site. Reuse
`components/site/GuestScreens.tsx` mockups. New section components under
`components/home/`. Sections, in order:

1. Header — product name, "Join the waitlist" anchor → `#waitlist`.
2. Hero — DJ-facing headline (e.g. "The DJ their guests talk about."), sub ("Trivia, requests
   and a recap, run from your phone. Guests just scan."), **email-only** field + "Get early
   access", mockup (guest phone + a DJ dashboard/queue card).
3. Problem — crowded booth, dead dinner hour, couples comparing DJs on price.
4. What your guests get — compact 5-up of the guest features using GuestScreens.
5. What you get — one-tap accept into your Spotify queue, planning questionnaire, big-screen
   display, your branding on every guest screen, post-event recap.
6. A site that sells you — preview of `/site/demo` with a link to it.
7. Your night in 3 steps — create the event, print the QR, run the night.
8. Early access — honest "we're building this with DJs"; what's next (your own domain, DJ
   software integration).
9. FAQ for DJs — do guests need an app; do I need Spotify (yes for queueing today); does it work
   with my DJ software (not yet, on the roadmap); is my data mine. No pricing on the page.
10. Waitlist (`#waitlist`) — full form: email (prefilled from hero), name, events/year (radio
    pills), event types (multi-select chips), DJ software (multi-select chips), honeypot,
    captcha text, submit. Success state replaces the form with a thank-you.
11. Footer — product name, link to DJ sign-in (`/dj/login`) for existing DJs.

Progressive profiling: the hero email submit does not post; it carries the email into the
full form (shared client state), scrolls to `#waitlist` and focuses Name.

## Testing
- Unit (vitest): zod schema (valid/invalid/option constraints, email normalization); captcha
  decision logic (v3 ok, v3 low score → challenge, v3 wrong action → challenge, v2 ok/fail,
  honeypot) with mocked fetch.
- Build must prerender `/` (static shell) and `/site/demo`.
- E2E optional for now.

## Settled after review (author's calls)
- **`?code=` alert**: renders as a banner above the hero, from a small client component reading
  `useSearchParams()` inside `<Suspense>`, so the rest of `/` prerenders. Drop
  `export const instant = false` if the build then prerenders `/`; keep it if not.
- **Middleware/CSP**: `middleware.ts` (Next 16 calls this Proxy; rename is out of scope here)
  only refreshes the Supabase session on `/`; no CSP exists, so the reCAPTCHA scripts
  (`www.google.com`, `www.gstatic.com`) need no header changes.
- **Grants**: RLS enabled with no policies **and** explicit
  `revoke all on waitlist_signups from anon, authenticated;` (mirrors the explicit-grant style of
  0034). `updated_at` is set in the upsert payload; no trigger.
- **Re-signup**: upsert on `email`; only overwrite optional fields the user actually provided
  (empty arrays / missing `events_per_year` keep earlier answers). `name` always updates.
- **Overwrite abuse**: anyone with a valid captcha can resubmit a known email and change its
  row. Accepted for MVP; no rate limiting beyond the captcha.
- **Keys and rollout**: the owner creates two reCAPTCHA key pairs (v3, v2) with `localhost`
  and the production domain (and the Vercel preview domain if previews must exercise captcha)
  registered, and the Supabase service-role key. Order: add env vars in Vercel → apply
  migrations 0062 and 0063 → deploy. Local dev without keys uses the dev bypass; the v3→v2 challenge
  path is covered by unit tests, plus a manual check once real keys exist.

## Sign-in gate (owner decision: gate it)
Today `/dj/login` calls `signInWithOtp` with no check, so any email gets an account. The
waitlist becomes the real way in:
- Add `approved_at timestamptz null` to `waitlist_signups`. The owner approves a DJ by setting
  it in the Supabase dashboard (no admin UI yet).
- Enforce **inside Supabase**, not only in our action — the anon key is public and the Auth API
  can be called directly. Use a **Before User Created auth hook**: a Postgres function (in the
  same or a follow-up migration) that rejects account creation unless
  `waitlist_signups.email` matches (case-insensitive) with `approved_at is not null`. Grant
  execute to `supabase_auth_admin` only; the function reads the table as that role, so grant it
  `select` on `waitlist_signups` (or make it `security definer`). Existing DJs already have
  accounts and are unaffected. Enable the hook in `supabase/config.jsonc` for local and in the
  dashboard (Auth → Hooks) for cloud — add it to the rollout order. Verify the hook's exact
  input/output contract in current Supabase docs while planning.
- `/dj/login`: switch the action to the existing `ActionForm` pattern so failures show inline
  (today it throws, which shows a hidden error in production). When the hook rejects, show
  "That email isn't approved yet." with a link to `/#waitlist`.

## Product name (owner decision: configurable)
`lib/brand.ts` exports the product name (and short tagline) read from
`NEXT_PUBLIC_PRODUCT_NAME`, falling back to a neutral placeholder. Every use reads from it: the
homepage header/footer, root layout `<title>`/description (currently "DJ Live Trivia"), and the
"powered by" line in `components/site/SiteFooter.tsx`. (Author's call: env-overridable
constant now; a DB/admin setting can replace it later.)

## Left to the builder
Section copy beyond what's above, exact visual design within the direction given, component
breakdown, how hero and full form share state, lazy-load mechanism for the captcha scripts.

## Open (owner)
- None.
