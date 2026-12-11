# Wedding Party Entertainment

A set of web apps a DJ uses to run the guest side of a wedding or private event. Guests join from their phones by scanning a QR code or typing a short code. They don't install an app or create an account.

> **Status:** early MVP, built to show DJs the idea and gather feedback. Expect rough edges and frequent changes.

## What it does

One DJ account runs many events. Each event has a join code and turns on the apps it needs.

| For guests | |
| --- | --- |
| **Event hub** | A landing page for the event. Before it starts, it shows a countdown and a trivia teaser, and it already takes song requests. |
| **Table finder** | Guests type their name (typos are fine) and see their table on the floor plan. |
| **Live trivia** | Multiple choice, played by table. Each table's answer is decided by majority vote, then there's a reveal and a live leaderboard. |
| **Song requests** | Guests search for songs, request them and upvote other requests. The DJ accepts a request in one tap and it goes into their Spotify queue. |
| **Recap** | A post-event page with the night's highlights, which can be password-protected, and a personal "Your night" card for each guest. |

| For the DJ | |
| --- | --- |
| **Dashboard** (`/dj`) | Create events, write and reorder trivia questions, manage guests and tables, run live sessions, set branding and vanity join codes, and end the event. |
| **Big screen** (`/display/...`) | A read-only display for a projector or TV that stays in sync with whatever's happening live. |
| **Share links** | QR codes, plus link previews that show the event's branding when the link is shared in a text or chat. |

### Guest routes at a glance

| Route | Purpose |
| --- | --- |
| `/event/[code]` | Event hub and entry point |
| `/find/[code]` | Table finder |
| `/play/[code]` | Trivia player |
| `/requests/[code]` | Song requests |
| `/display/[code]` | Big-screen display |
| `/recap/[slug]` | Post-event recap |

## Tech stack

- **[Next.js 16](https://nextjs.org) (App Router)** with React 19. This version has breaking changes from older Next.js. Read `node_modules/next/dist/docs/` before relying on what you remember (see `AGENTS.md`).
- **[Supabase](https://supabase.com)**: Postgres with row-level security, Realtime for live sync, Auth (magic link, DJs only) and Storage (logos, floor plans).
- **Tailwind CSS 4** + **shadcn/ui** (Base UI primitives).
- **Spotify Web API** for track search and the DJ's playback queue. This will be replaced by a commercial music catalog before wider launch. Calls already go through a `MusicCatalog` interface, so the swap stays local.
- **Vitest** for unit tests, **Playwright** for end-to-end tests.
- Deployed on **Vercel**.

## Getting started

### Prerequisites

- Node 22 (`nvm use` reads `.nvmrc`)
- Docker, for the local Supabase stack
- [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started)

### 1. Install and start the local backend

```bash
npm install
supabase start          # Postgres, Auth, Realtime, Storage, Mailpit; applies supabase/migrations
supabase status -o env  # prints the URLs and keys you need below
```

### 2. Configure `.env.local`

```bash
# From `supabase status -o env`
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321    # API_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY=...                  # ANON_KEY
SUPABASE_SECRET_KEY=...                            # SECRET_KEY (server-only)
MAILPIT_URL=http://127.0.0.1:54324                 # MAILPIT_URL: e2e reads magic links here

# Optional: only for song requests and the Spotify queue
SPOTIFY_CLIENT_ID=...
SPOTIFY_CLIENT_SECRET=...
SPOTIFY_REDIRECT_URI=http://127.0.0.1:3000/dj/spotify/callback

# Optional: absolute origin for link-preview images.
# Falls back to Vercel's production URL, then http://localhost:$PORT.
SITE_URL=

# Optional: only for `npm run seed:event` and `npm run demo:user`
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres
```

### 3. Run it

```bash
npm run dev
```

Open http://127.0.0.1:3000/dj/login and sign in with any email. The local stack doesn't send real email: get the code (or the link) from Mailpit at http://127.0.0.1:54324. Once signed in, you can set a password under Business profile.

> Use `127.0.0.1`, not `localhost`. Supabase Auth redirects only to the URLs allowed in `supabase/config.jsonc`, and a mismatch sends you back to the home page without signing you in.

### 4. Seed a demo event (optional)

Sign in once so your DJ account exists, then run:

```bash
npm run seed:event -- --dj-email=you@example.com [--tables=10] [--questions=8] [--env-file=.env.local]
```

This creates an event with tables, guests and trivia questions. It connects to Postgres directly and bypasses RLS, so **never point it at production**.

### 5. Create a demo account for a lead (optional)

```bash
npm run demo:user -- --email=lead@acme.com [--password=...] [--business="Acme DJs"] [--event-name="..."] [--blank] [--env-file=.env.local]
```

This creates a confirmed account with a password, a business profile and one event. The event is filled with fake data, or left empty with `--blank`. Leave out `--password` to get a generated one. Make one account per lead, so leads never see each other's changes. The script only creates rows for the new account. It needs `SUPABASE_SECRET_KEY` and `DATABASE_URL`, so check which project `--env-file` points at before you run it.

### Auth settings on the hosted project

`supabase/config.jsonc` configures only the local stack. On the hosted project, match it in the dashboard: Auth -> Providers -> Email (confirm email on, minimum password length 8), and paste `supabase/templates/sign_in.html` into both the "Confirm signup" and "Magic link" email templates so emails carry the 6-digit code.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build and serve |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Playwright tests. Needs the local Supabase stack and a running app. |
| `npm run lint` | ESLint |
| `npm run seed:event` | Seed a demo event (see above) |
| `npm run demo:user` | Create a password-login demo account for a lead (see above) |

## Project layout

```
app/                Next.js routes: /dj (dashboard), guest routes, /api handlers
components/         Shared React components; components/ui is shadcn
lib/domain/         Pure business logic (scoring, seating, ranking, join codes...). Unit tested.
lib/db/             Supabase queries, one module per table or aggregate
lib/spotify/        Spotify OAuth, search and queue client
lib/supabase/       Browser and server Supabase clients
supabase/migrations SQL migrations, the source of truth for the schema and RLS
e2e/                Playwright specs and helpers (seeding, Mailpit login)
docs/superpowers/   Design specs and implementation plans for every feature
```

Dependencies point inward. Routes and components call `lib/db` and `lib/domain`. `lib/domain` has no I/O and imports neither Supabase nor Next.js. New business rules go in `lib/domain`, with a test next to them.

## Design docs

Each feature has a written spec in `docs/superpowers/specs/` and a step-by-step plan in `docs/superpowers/plans/`. To understand why something works the way it does, start there. Good first reads:

- `2026-11-30-dj-trivia-app-design.md`: the original concept and data model
- `2026-12-03-epic-a-foundation-design.md`: event config, branding and the current MVP scope

## CI/CD

- **Pull requests:** `.github/workflows/e2e.yml` starts Supabase in CI, builds the app and runs the Playwright suite.
- **Merge to `main`:** `.github/workflows/deploy.yml` reruns e2e, pushes migrations to the production Supabase project, then deploys to Vercel. It skips the Vercel deploy when only non-app files changed (`scripts/needsVercelDeploy.mjs`).

Migrations run before the app deploys, so a schema change must keep working with the code that's live at the time.

## Known limitations

- **Spotify developer mode** allows at most 5 connected DJ accounts and doesn't allow commercial use. That's fine for demos, but the catalog has to be swapped before a 6th DJ connects or the first paid event.
- Guests are anonymous by design: identity is tied to the device and the table, with no accounts.
