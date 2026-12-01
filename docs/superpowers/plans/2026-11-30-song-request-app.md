# Song Request App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a guest song-request tool with live vote-ranked requests and a one-tap DJ accept that pushes the song onto the DJ's real Spotify playback queue, with an optional public mirror of that queue.

**Architecture:** Its own Next.js (App Router) project — a separate deployable sub-app from the DJ trivia app, same as that app is its own project — backed by the **same** Supabase Postgres instance (this plan's migration is additive on top of the trivia app's `events`/`tables` tables, which must already be deployed to that Supabase project). Server actions/API routes handle all writes and all Spotify calls (search, OAuth, queue push/read); Supabase Realtime pushes `song_requests`/`request_votes`/`spotify_queue_snapshot` row changes to `/dj` and `/display` clients. Pure domain logic (request ranking, token-refresh decision, queue-snapshot mapping) is isolated from Supabase/Spotify I/O so it's unit-testable without either.

**Tech Stack:** Next.js 15 (App Router, TypeScript), Supabase (Postgres, Realtime, Auth via `@supabase/ssr`), Spotify Web API (client-credentials + Authorization Code flows), Vitest, Supabase CLI.

**Spec:** `docs/superpowers/specs/2026-11-30-song-request-app-design.md`

## Global Constraints

- A Spotify app must be registered (client ID/secret, redirect URI) before any OAuth task starts — this is a hard prerequisite, not a build step.
- DJ's Spotify account must be Premium — the queue-add and queue-read endpoints are Premium-gated; no workaround exists.
- One request per song per event: dedupe on `(event_id, spotify_track_id)` where `status = 'pending'`; a second table requesting the same song becomes a vote, not a new row.
- A table votes at most once per request — unique on `(request_id, table_id)`.
- `events.spotify_queue_public` defaults to `false`.
- No in-Spotify queue remove/reorder — Spotify's API has no such endpoint for anyone, so none is attempted.
- Fixed 3-second poll interval for the Spotify queue mirror — no adaptive backoff in v1.
- Node 20+, npm, Supabase CLI (`supabase`) for local dev DB — same as the trivia app.
- This plan assumes the trivia app's `0001_init.sql` migration (specifically `events` and `tables`) is already applied to the shared Supabase project; this plan's migration only adds to it.

## Review Focus

- Two different tables request the same song — the second request must register as a vote on the existing pending row, not a duplicate. Covered in Task 6.
- DJ taps "accept" with no active Spotify playback device — the button must show "Start playback on a device first" and the request must stay `pending`, not silently flip to `accepted`. Covered in Task 7.
- DJ's stored Spotify access token is expired at accept-time — it must refresh transparently using the stored refresh token; if the refresh itself fails, the DJ must see a "reconnect Spotify" prompt, not a crash. Covered in Task 4.
- Two guests at the same table vote on the same request from two phones — the second vote must be a silent no-op (unique constraint), not an error and not a double count. Covered in Task 6.
- DJ turns `spotify_queue_public` off mid-event — `/display`'s Now Playing/Up Next panel must disappear on the next realtime push, while the vote-ranked pending list keeps working regardless. Covered in Task 9.

---

## File Structure

```
lib/supabase/env.ts              # Supabase env var validation (pure) — mirrors trivia app
lib/supabase/browserClient.ts    # browser Supabase client — mirrors trivia app
lib/supabase/serverClient.ts     # server/action Supabase client — mirrors trivia app
lib/spotify/env.ts               # Spotify env var validation (pure)
lib/spotify/appToken.ts          # client-credentials token fetch + in-memory cache
lib/spotify/search.ts            # track search against Spotify API
lib/spotify/oauth.ts             # authorization URL, code exchange, token refresh
lib/spotify/queue.ts             # push to / read DJ's live Spotify queue
lib/domain/requestRanking.ts     # vote-count ranking (pure)
lib/domain/tokenRefresh.ts       # expired-token decision (pure)
lib/domain/queueSnapshot.ts      # raw Spotify queue response -> stored snapshot shape (pure)
lib/db/djSpotifyTokens.ts        # token storage/retrieval against Supabase
lib/db/songRequests.ts           # song_requests CRUD + dedupe-or-vote against Supabase
lib/db/requestVotes.ts           # request_votes CRUD against Supabase
lib/db/spotifyQueueSnapshot.ts   # spotify_queue_snapshot upsert/read against Supabase
lib/db/eventsSpotifySettings.ts  # events.spotify_queue_public read/toggle against Supabase
supabase/migrations/0002_song_requests.sql
app/dj/page.tsx                            # DJ dashboard: connect Spotify, create event
app/dj/[eventId]/page.tsx                  # manage tables, toggle public queue
app/dj/[eventId]/queue/page.tsx            # live ranked request queue: accept/reject
app/dj/[eventId]/queue/QueueControl.tsx
app/dj/spotify/callback/route.ts           # OAuth redirect handler
app/play/[sessionCode]/page.tsx            # guest: table select -> search/request/vote
app/play/[sessionCode]/PlayClient.tsx
app/display/[sessionCode]/page.tsx         # public mirror: ranked list + Now Playing strip
app/display/[sessionCode]/DisplayClient.tsx
app/api/spotify/search/route.ts
app/api/requests/route.ts
app/api/requests/[requestId]/accept/route.ts
app/api/requests/[requestId]/reject/route.ts
```

---

### Task 1: Project scaffold & Supabase env validation

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`
- Create: `lib/supabase/env.ts`
- Test: `lib/supabase/env.test.ts`

**Interfaces:**
- Produces: `getSupabaseEnv(): { url: string; anonKey: string }` — throws `Error` if `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` is unset.

- [ ] **Step 1: Scaffold the Next.js project**

```bash
npx create-next-app@latest . --typescript --app --no-tailwind --eslint --src-dir=false --import-alias "@/*"
npm install @supabase/supabase-js @supabase/ssr
npm install -D vitest
```

- [ ] **Step 2: Add `vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { environment: 'node' },
})
```

Add to `package.json` scripts: `"test": "vitest run"`.

- [ ] **Step 3: Write the failing test**

```ts
// lib/supabase/env.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { getSupabaseEnv } from './env'

describe('getSupabaseEnv', () => {
  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  })

  it('throws when url is missing', () => {
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key'
    expect(() => getSupabaseEnv()).toThrow('NEXT_PUBLIC_SUPABASE_URL')
  })

  it('returns both values when set', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key'
    expect(getSupabaseEnv()).toEqual({
      url: 'https://example.supabase.co',
      anonKey: 'anon-key',
    })
  })
})
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npx vitest run lib/supabase/env.test.ts`
Expected: FAIL with "Cannot find module './env'".

- [ ] **Step 5: Implement `getSupabaseEnv(): { url: string; anonKey: string }` in `lib/supabase/env.ts`**

Throw `Error('Missing NEXT_PUBLIC_SUPABASE_URL')` / `Error('Missing NEXT_PUBLIC_SUPABASE_ANON_KEY')` for each missing var, same as the trivia app's `lib/supabase/env.ts`.

- [ ] **Step 6: Run test to verify it passes**

Run: `npx vitest run lib/supabase/env.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 7: Add the server and browser Supabase clients**

`lib/supabase/serverClient.ts` (`createClient(): Promise<SupabaseClient>`, cookie-backed, `@supabase/ssr` `createServerClient`) and `lib/supabase/browserClient.ts` (`createClient(): SupabaseClient`, `createBrowserClient`) — identical pattern to the trivia app's `lib/supabase/serverClient.ts` and `lib/supabase/browserClient.ts`.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "chore: scaffold Next.js project with Supabase env validation and clients"
```

---

### Task 2: Database migration (song requests schema)

**Files:**
- Create: `supabase/migrations/0002_song_requests.sql`

**Interfaces:**
- Produces: `events.spotify_queue_public` column; tables `dj_spotify_tokens`, `song_requests`, `request_votes`, `spotify_queue_snapshot` — available to every later task's `lib/db/*.ts` queries.
- Consumes: pre-existing `events`, `tables`, `auth.users` from the trivia app's `0001_init.sql` (see Global Constraints).

- [ ] **Step 1: Write the migration**

```sql
-- supabase/migrations/0002_song_requests.sql
alter table events add column spotify_queue_public boolean not null default false;

create table dj_spotify_tokens (
  dj_user_id uuid primary key references auth.users(id),
  access_token text not null,
  refresh_token text not null,
  expires_at timestamptz not null
);

create table song_requests (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  spotify_track_id text not null,
  title text not null,
  artist text not null,
  album_art_url text,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'played')),
  requested_at timestamptz not null default now()
);
create unique index song_requests_pending_track_idx on song_requests (event_id, spotify_track_id) where status = 'pending';

create table request_votes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references song_requests(id) on delete cascade,
  table_id uuid not null references tables(id) on delete cascade,
  voted_at timestamptz not null default now(),
  unique (request_id, table_id)
);

create table spotify_queue_snapshot (
  event_id uuid primary key references events(id) on delete cascade,
  now_playing jsonb,
  queue jsonb not null default '[]'::jsonb,
  fetched_at timestamptz not null default now()
);

alter table dj_spotify_tokens enable row level security;
alter table song_requests enable row level security;
alter table request_votes enable row level security;
alter table spotify_queue_snapshot enable row level security;

create policy "dj manages own token" on dj_spotify_tokens for all using (auth.uid() = dj_user_id);

create policy "public reads requests" on song_requests for select using (true);
create policy "public inserts requests" on song_requests for insert with check (true);
create policy "dj updates own event requests" on song_requests for update
  using (event_id in (select id from events where dj_user_id = auth.uid()));

create policy "public reads votes" on request_votes for select using (true);
create policy "public inserts votes" on request_votes for insert with check (true);

create policy "public reads queue snapshot" on spotify_queue_snapshot for select using (true);
create policy "dj writes own queue snapshot" on spotify_queue_snapshot for all
  using (event_id in (select id from events where dj_user_id = auth.uid()));
```

- [ ] **Step 2: Apply the migration locally**

Run: `supabase db reset`
Expected: migration applies with no errors; output lists `Applying migration 0002_song_requests.sql...`.

- [ ] **Step 3: Verify schema**

Run: `supabase db psql -c "\d song_requests"`
Expected: output shows the `status` check constraint and the partial unique index on `(event_id, spotify_track_id)`.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/0002_song_requests.sql
git commit -m "feat: add song request schema and RLS policies"
```

---

### Task 3: Spotify app-only token + track search

**Files:**
- Create: `lib/spotify/env.ts`
- Test: `lib/spotify/env.test.ts`
- Create: `lib/spotify/appToken.ts`
- Test: `lib/spotify/appToken.test.ts`
- Create: `lib/spotify/search.ts`
- Create: `app/api/spotify/search/route.ts`

**Interfaces:**
- Produces: `getSpotifyEnv(): { clientId: string; clientSecret: string; redirectUri: string }`. `getAppToken(deps?: { fetchImpl?: typeof fetch; now?: () => number }): Promise<string>` — returns a cached token, refetching only once the cached one has expired. `searchTracks(query: string, accessToken: string, fetchImpl?: typeof fetch): Promise<Array<{ id: string; title: string; artist: string; albumArtUrl: string | null }>>`.

- [ ] **Step 1: Write the failing test for env validation**

```ts
// lib/spotify/env.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { getSpotifyEnv } from './env'

describe('getSpotifyEnv', () => {
  beforeEach(() => {
    delete process.env.SPOTIFY_CLIENT_ID
    delete process.env.SPOTIFY_CLIENT_SECRET
    delete process.env.SPOTIFY_REDIRECT_URI
  })

  it('throws when any var is missing', () => {
    expect(() => getSpotifyEnv()).toThrow('SPOTIFY_CLIENT_ID')
  })

  it('returns all three values when set', () => {
    process.env.SPOTIFY_CLIENT_ID = 'id'
    process.env.SPOTIFY_CLIENT_SECRET = 'secret'
    process.env.SPOTIFY_REDIRECT_URI = 'https://example.com/callback'
    expect(getSpotifyEnv()).toEqual({
      clientId: 'id',
      clientSecret: 'secret',
      redirectUri: 'https://example.com/callback',
    })
  })
})
```

- [ ] **Step 2: Run test to verify it fails, then implement `getSpotifyEnv()`**

Same missing-var-throws pattern as `lib/supabase/env.ts` (Task 1), one `Error` per missing var, naming the var.
Run: `npx vitest run lib/spotify/env.test.ts` — Expected: PASS (2 tests).

- [ ] **Step 3: Write the failing test for app-token caching**

```ts
// lib/spotify/appToken.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { getAppToken } from './appToken'

beforeEach(() => {
  process.env.SPOTIFY_CLIENT_ID = 'id'
  process.env.SPOTIFY_CLIENT_SECRET = 'secret'
  process.env.SPOTIFY_REDIRECT_URI = 'https://example.com/callback'
})

describe('getAppToken', () => {
  it('fetches a token and caches it until expiry', async () => {
    let callCount = 0
    const fetchImpl = vi.fn(async () => {
      callCount += 1
      return new Response(JSON.stringify({ access_token: `token-${callCount}`, expires_in: 3600 }))
    })
    let currentTime = 0
    const now = () => currentTime

    const first = await getAppToken({ fetchImpl, now })
    currentTime += 1000 // 1 second later, well within the 3600s expiry
    const second = await getAppToken({ fetchImpl, now })

    expect(first).toBe('token-1')
    expect(second).toBe('token-1')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('refetches once the cached token has expired', async () => {
    let callCount = 0
    const fetchImpl = vi.fn(async () => {
      callCount += 1
      return new Response(JSON.stringify({ access_token: `token-${callCount}`, expires_in: 3600 }))
    })
    let currentTime = 0
    const now = () => currentTime

    await getAppToken({ fetchImpl, now })
    currentTime += 3600 * 1000 + 1
    const second = await getAppToken({ fetchImpl, now })

    expect(second).toBe('token-2')
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })
})
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npx vitest run lib/spotify/appToken.test.ts`
Expected: FAIL with "Cannot find module './appToken'".

- [ ] **Step 5: Implement `getAppToken(deps?)` in `lib/spotify/appToken.ts`**

Module-level `let cached: { token: string; expiresAt: number } | null = null`. On call: if `cached` exists and `now() < cached.expiresAt`, return `cached.token`. Otherwise POST to `https://accounts.spotify.com/api/token` with `grant_type=client_credentials` and `Authorization: Basic base64(clientId:clientSecret)` using `getSpotifyEnv()`, parse `{ access_token, expires_in }`, set `cached = { token: access_token, expiresAt: now() + expires_in * 1000 }`, return the token.

- [ ] **Step 6: Run test to verify it passes**

Run: `npx vitest run lib/spotify/appToken.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 7: Add track search**

```ts
// lib/spotify/search.ts
export async function searchTracks(
  query: string,
  accessToken: string,
  fetchImpl: typeof fetch = fetch
): Promise<Array<{ id: string; title: string; artist: string; albumArtUrl: string | null }>> {
  const url = `https://api.spotify.com/v1/search?type=track&limit=10&q=${encodeURIComponent(query)}`
  const response = await fetchImpl(url, { headers: { Authorization: `Bearer ${accessToken}` } })
  if (!response.ok) throw new Error(`Spotify search failed: ${response.status}`)
  const body = await response.json()
  return body.tracks.items.map((track: any) => ({
    id: track.id,
    title: track.name,
    artist: track.artists.map((a: any) => a.name).join(', '),
    albumArtUrl: track.album.images[0]?.url ?? null,
  }))
}
```

- [ ] **Step 8: Add the search API route**

```ts
// app/api/spotify/search/route.ts
import { getAppToken } from '@/lib/spotify/appToken'
import { searchTracks } from '@/lib/spotify/search'

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get('q') ?? ''
  if (!query) return Response.json({ tracks: [] })
  const token = await getAppToken()
  const tracks = await searchTracks(query, token)
  return Response.json({ tracks })
}
```

- [ ] **Step 9: Manually verify**

Run `npm run dev`, visit `/api/spotify/search?q=thunderstruck`.
Expected: JSON response with a `tracks` array of real Spotify results.

- [ ] **Step 10: Commit**

```bash
git add lib/spotify/env.ts lib/spotify/env.test.ts lib/spotify/appToken.ts lib/spotify/appToken.test.ts lib/spotify/search.ts app/api/spotify/search
git commit -m "feat: add Spotify app-token caching and track search"
```

---

### Task 4: DJ Spotify OAuth connect + token refresh

**Files:**
- Create: `lib/spotify/oauth.ts`
- Create: `lib/domain/tokenRefresh.ts`
- Test: `lib/domain/tokenRefresh.test.ts`
- Create: `lib/db/djSpotifyTokens.ts`
- Create: `app/dj/spotify/connect/route.ts`
- Create: `app/dj/spotify/callback/route.ts`

**Interfaces:**
- Consumes: `getSpotifyEnv()` from Task 3, `createClient()` (server) from Task 1.
- Produces: `isTokenExpired(expiresAt: string, now?: () => number): boolean`. `buildAuthorizeUrl(state: string): string`. `exchangeCodeForTokens(code: string, fetchImpl?: typeof fetch): Promise<{ accessToken: string; refreshToken: string; expiresAt: string }>`. `refreshAccessToken(refreshToken: string, fetchImpl?: typeof fetch): Promise<{ accessToken: string; expiresAt: string }>`. `getValidAccessToken(djUserId: string): Promise<string | null>` — refreshes and persists transparently if expired, returns `null` if no token row exists or the stored refresh token itself fails — relied on by Task 7's accept action and Task 8's queue poller.

- [ ] **Step 1: Write the failing test for the pure expiry check**

```ts
// lib/domain/tokenRefresh.test.ts
import { describe, it, expect } from 'vitest'
import { isTokenExpired } from './tokenRefresh'

describe('isTokenExpired', () => {
  it('is false when expiry is in the future', () => {
    expect(isTokenExpired('2026-12-01T00:00:00Z', () => Date.parse('2026-11-30T00:00:00Z'))).toBe(false)
  })

  it('is true when expiry is in the past', () => {
    expect(isTokenExpired('2026-11-30T00:00:00Z', () => Date.parse('2026-12-01T00:00:00Z'))).toBe(true)
  })
})
```

- [ ] **Step 2: Run test to verify it fails, then implement `isTokenExpired(expiresAt, now = Date.now)` in `lib/domain/tokenRefresh.ts`**

`return now() >= Date.parse(expiresAt)`.
Run: `npx vitest run lib/domain/tokenRefresh.test.ts` — Expected: PASS (2 tests).

- [ ] **Step 3: Add the OAuth helpers**

```ts
// lib/spotify/oauth.ts
import { getSpotifyEnv } from './env'

const SCOPES = 'user-read-playback-state user-modify-playback-state'

export function buildAuthorizeUrl(state: string): string {
  const { clientId, redirectUri } = getSpotifyEnv()
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    scope: SCOPES,
    redirect_uri: redirectUri,
    state,
  })
  return `https://accounts.spotify.com/authorize?${params}`
}

export async function exchangeCodeForTokens(code: string, fetchImpl: typeof fetch = fetch) {
  const { clientId, clientSecret, redirectUri } = getSpotifyEnv()
  const body = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri })
  const response = await fetchImpl('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  })
  if (!response.ok) throw new Error(`Spotify token exchange failed: ${response.status}`)
  const data = await response.json()
  return {
    accessToken: data.access_token as string,
    refreshToken: data.refresh_token as string,
    expiresAt: new Date(Date.now() + data.expires_in * 1000).toISOString(),
  }
}

export async function refreshAccessToken(refreshToken: string, fetchImpl: typeof fetch = fetch) {
  const { clientId, clientSecret } = getSpotifyEnv()
  const body = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken })
  const response = await fetchImpl('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  })
  if (!response.ok) throw new Error(`Spotify token refresh failed: ${response.status}`)
  const data = await response.json()
  return { accessToken: data.access_token as string, expiresAt: new Date(Date.now() + data.expires_in * 1000).toISOString() }
}
```

- [ ] **Step 4: Add the token data layer**

```ts
// lib/db/djSpotifyTokens.ts
import { createClient } from '@/lib/supabase/serverClient'
import { isTokenExpired } from '@/lib/domain/tokenRefresh'
import { refreshAccessToken } from '@/lib/spotify/oauth'

export async function saveTokens(djUserId: string, accessToken: string, refreshToken: string, expiresAt: string) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('dj_spotify_tokens')
    .upsert({ dj_user_id: djUserId, access_token: accessToken, refresh_token: refreshToken, expires_at: expiresAt })
  if (error) throw error
}

export async function getValidAccessToken(djUserId: string): Promise<string | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('dj_spotify_tokens')
    .select('access_token, refresh_token, expires_at')
    .eq('dj_user_id', djUserId)
    .maybeSingle()
  if (error) throw error
  if (!data) return null

  if (!isTokenExpired(data.expires_at)) return data.access_token

  try {
    const refreshed = await refreshAccessToken(data.refresh_token)
    await supabase
      .from('dj_spotify_tokens')
      .update({ access_token: refreshed.accessToken, expires_at: refreshed.expiresAt })
      .eq('dj_user_id', djUserId)
    return refreshed.accessToken
  } catch {
    return null
  }
}
```

- [ ] **Step 5: Add the connect and callback routes**

```ts
// app/dj/spotify/connect/route.ts
import { createClient } from '@/lib/supabase/serverClient'
import { buildAuthorizeUrl } from '@/lib/spotify/oauth'
import { redirect } from 'next/navigation'

export async function GET() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) redirect('/dj/login')
  redirect(buildAuthorizeUrl(data.user.id))
}
```

```ts
// app/dj/spotify/callback/route.ts
import { exchangeCodeForTokens } from '@/lib/spotify/oauth'
import { saveTokens } from '@/lib/db/djSpotifyTokens'
import { redirect } from 'next/navigation'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const djUserId = url.searchParams.get('state')
  if (!code || !djUserId) redirect('/dj?spotify=error')

  const tokens = await exchangeCodeForTokens(code)
  await saveTokens(djUserId, tokens.accessToken, tokens.refreshToken, tokens.expiresAt)
  redirect('/dj?spotify=connected')
}
```

- [ ] **Step 6: Manually verify the OAuth round trip**

Run `npm run dev`, log in as a DJ, visit `/dj/spotify/connect`, approve on Spotify's consent screen.
Expected: redirected back to `/dj?spotify=connected`; `select * from dj_spotify_tokens` shows a row for that DJ.

- [ ] **Step 7: Commit**

```bash
git add lib/spotify/oauth.ts lib/domain/tokenRefresh.ts lib/domain/tokenRefresh.test.ts lib/db/djSpotifyTokens.ts app/dj/spotify
git commit -m "feat: add DJ Spotify OAuth connect flow and transparent token refresh"
```

---

### Task 5: Request ranking domain logic (pure)

**Files:**
- Create: `lib/domain/requestRanking.ts`
- Test: `lib/domain/requestRanking.test.ts`

**Interfaces:**
- Produces: `rankRequests(requests: Array<{ id: string; requestedAt: string }>, votes: Array<{ requestId: string; tableId: string }>): Array<{ requestId: string; voteCount: number; rank: number }>` — relied on by Task 6's listing query shape and Task 7/8/9's rendering.

- [ ] **Step 1: Write the failing test**

```ts
// lib/domain/requestRanking.test.ts
import { describe, it, expect } from 'vitest'
import { rankRequests } from './requestRanking'

const requests = [
  { id: 'r1', requestedAt: '2026-11-30T20:00:00Z' },
  { id: 'r2', requestedAt: '2026-11-30T20:01:00Z' },
  { id: 'r3', requestedAt: '2026-11-30T20:02:00Z' },
]

describe('rankRequests', () => {
  it('ranks by vote count, descending', () => {
    const votes = [
      { requestId: 'r1', tableId: 't1' },
      { requestId: 'r1', tableId: 't2' },
      { requestId: 'r2', tableId: 't1' },
    ]
    const result = rankRequests(requests, votes)
    expect(result[0]).toEqual({ requestId: 'r1', voteCount: 2, rank: 1 })
    expect(result[1]).toEqual({ requestId: 'r2', voteCount: 1, rank: 2 })
  })

  it('gives tied requests the same rank, ordered by request time as a stable tiebreak', () => {
    const votes = [
      { requestId: 'r2', tableId: 't1' },
      { requestId: 'r1', tableId: 't1' },
    ]
    const result = rankRequests(requests, votes)
    expect(result[0]).toEqual({ requestId: 'r1', voteCount: 1, rank: 1 })
    expect(result[1]).toEqual({ requestId: 'r2', voteCount: 1, rank: 1 })
    expect(result[2]).toEqual({ requestId: 'r3', voteCount: 0, rank: 3 })
  })

  it('returns every request at rank 1 with zero votes when there are none yet', () => {
    const result = rankRequests(requests, [])
    expect(result.every((r) => r.voteCount === 0 && r.rank === 1)).toBe(true)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/domain/requestRanking.test.ts`
Expected: FAIL with "Cannot find module './requestRanking'".

- [ ] **Step 3: Implement `rankRequests(requests, votes)` in `lib/domain/requestRanking.ts`**

Same shape as the trivia app's `computeLeaderboard` (`lib/domain/leaderboard.ts`): count votes per request, sort descending by count with `requestedAt` ascending as the stable tiebreak, assign shared ranks to ties.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/domain/requestRanking.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add lib/domain/requestRanking.ts lib/domain/requestRanking.test.ts
git commit -m "feat: add pure vote-ranking logic for song requests"
```

---

### Task 6: Song requests/votes data layer + guest play page

**Files:**
- Create: `lib/db/songRequests.ts`
- Create: `lib/db/requestVotes.ts`
- Create: `lib/db/eventsByJoinCode.ts`
- Create: `lib/db/tables.ts`
- Create: `app/play/[sessionCode]/page.tsx`
- Create: `app/play/[sessionCode]/PlayClient.tsx`
- Create: `app/api/requests/route.ts`

**Interfaces:**
- Consumes: `createClient()` from Task 1, `rankRequests()` from Task 5.
- Produces: `submitOrVoteRequest(eventId: string, tableId: string, track: { id: string; title: string; artist: string; albumArtUrl: string | null }): Promise<void>` — looks up a pending row for `(event_id, track.id)`; if found, inserts a vote for `tableId` (ignored on conflict); if not, inserts the request row and a vote for `tableId` in the same call. `listPendingRequestsForEvent(eventId: string): Promise<Array<{ id: string; spotifyTrackId: string; title: string; artist: string; albumArtUrl: string | null; requestedAt: string }>>`. `getEventByJoinCode(joinCode: string): Promise<{ id: string; djUserId: string; spotifyQueuePublic: boolean } | null>` — relied on by Task 7 (DJ queue page), Task 8/9 (display page).

- [ ] **Step 1: Add the join-code lookup and tables data layer**

```ts
// lib/db/eventsByJoinCode.ts
import { createClient } from '@/lib/supabase/serverClient'

export async function getEventByJoinCode(joinCode: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('events')
    .select('id, dj_user_id, spotify_queue_public')
    .eq('join_code', joinCode)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return { id: data.id, djUserId: data.dj_user_id, spotifyQueuePublic: data.spotify_queue_public }
}
```

```ts
// lib/db/tables.ts
import { createClient } from '@/lib/supabase/serverClient'

export async function listTablesForEvent(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase.from('tables').select('id, label').eq('event_id', eventId).order('label')
  if (error) throw error
  return data
}
```

- [ ] **Step 2: Add the votes data layer**

```ts
// lib/db/requestVotes.ts
import { createClient } from '@/lib/supabase/serverClient'

export async function addVote(requestId: string, tableId: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('request_votes').upsert(
    { request_id: requestId, table_id: tableId },
    { onConflict: 'request_id,table_id', ignoreDuplicates: true }
  )
  if (error) throw error
}

export async function listVotesForEvent(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('request_votes')
    .select('request_id, table_id, song_requests!inner(event_id)')
    .eq('song_requests.event_id', eventId)
  if (error) throw error
  return data.map((v: any) => ({ requestId: v.request_id, tableId: v.table_id }))
}
```

- [ ] **Step 3: Add the song requests data layer**

```ts
// lib/db/songRequests.ts
import { createClient } from '@/lib/supabase/serverClient'
import { addVote } from './requestVotes'

export async function submitOrVoteRequest(
  eventId: string,
  tableId: string,
  track: { id: string; title: string; artist: string; albumArtUrl: string | null }
) {
  const supabase = await createClient()
  const { data: existing, error: lookupError } = await supabase
    .from('song_requests')
    .select('id')
    .eq('event_id', eventId)
    .eq('spotify_track_id', track.id)
    .eq('status', 'pending')
    .maybeSingle()
  if (lookupError) throw lookupError

  if (existing) {
    await addVote(existing.id, tableId)
    return
  }

  const { data: created, error: insertError } = await supabase
    .from('song_requests')
    .insert({
      event_id: eventId,
      spotify_track_id: track.id,
      title: track.title,
      artist: track.artist,
      album_art_url: track.albumArtUrl,
    })
    .select('id')
    .single()
  if (insertError) throw insertError

  await addVote(created.id, tableId)
}

export async function listPendingRequestsForEvent(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('song_requests')
    .select('id, spotify_track_id, title, artist, album_art_url, requested_at')
    .eq('event_id', eventId)
    .eq('status', 'pending')
  if (error) throw error
  return data.map((r) => ({
    id: r.id,
    spotifyTrackId: r.spotify_track_id,
    title: r.title,
    artist: r.artist,
    albumArtUrl: r.album_art_url,
    requestedAt: r.requested_at,
  }))
}
```

- [ ] **Step 4: Add the guest play page and client**

`app/play/[sessionCode]/page.tsx`: resolve `getEventByJoinCode(sessionCode)` (render "Session not found" if `null`, same pattern as the trivia app's `/play` page), then `listTablesForEvent`. Pass to `PlayClient`.

`app/play/[sessionCode]/PlayClient.tsx` (`'use client'`): table picker stored in `localStorage` under `tableId` (same pattern as the trivia app's `PlayClient`), then a search box that calls `GET /api/spotify/search?q=...`, renders results, and on tap calls `POST /api/requests` with `{ eventId, tableId, track }`.

- [ ] **Step 5: Add the submit/vote API route**

```ts
// app/api/requests/route.ts
import { submitOrVoteRequest } from '@/lib/db/songRequests'

export async function POST(request: Request) {
  const { eventId, tableId, track } = await request.json()
  await submitOrVoteRequest(eventId, tableId, track)
  return Response.json({ ok: true })
}
```

- [ ] **Step 6: Manually verify dedupe-as-vote and double-vote no-op**

Run `npm run dev`. Open `/play/<joinCode>` in two tabs, pick **different** tables, search and submit the **same song** from both.
Expected: `select * from song_requests` shows exactly one row for that track; `select * from request_votes` shows two rows (one per table) — confirms the Review Focus scenario "second table requesting the same song registers as a vote."

Then submit that same song again from one of the two tabs (same table, same track).
Expected: `request_votes` still shows only two rows total — confirms the same-table double-vote no-op.

- [ ] **Step 7: Commit**

```bash
git add lib/db/songRequests.ts lib/db/requestVotes.ts lib/db/eventsByJoinCode.ts lib/db/tables.ts "app/play/[sessionCode]" app/api/requests/route.ts
git commit -m "feat: add song request/vote data layer and guest play page"
```

---

### Task 7: DJ live queue page — accept/reject wired to Spotify

**Files:**
- Create: `lib/spotify/queue.ts`
- Create: `app/dj/[eventId]/queue/page.tsx`
- Create: `app/dj/[eventId]/queue/QueueControl.tsx`
- Create: `app/api/requests/[requestId]/accept/route.ts`
- Create: `app/api/requests/[requestId]/reject/route.ts`
- Modify: `lib/db/songRequests.ts` (add `acceptRequest`, `rejectRequest`)

**Interfaces:**
- Consumes: `getValidAccessToken()` from Task 4, `listPendingRequestsForEvent()`/`listVotesForEvent()` from Task 6, `rankRequests()` from Task 5.
- Produces: `pushToQueue(accessToken: string, spotifyTrackId: string, fetchImpl?: typeof fetch): Promise<void>` — throws an `Error` whose message starts with `NO_ACTIVE_DEVICE` when Spotify responds 404, so the caller can distinguish "no device" from other failures. `acceptRequest(requestId: string): Promise<void>`, `rejectRequest(requestId: string): Promise<void>` — relied on by Task 8's "played" transition and Task 9's accepted-list behavior.

- [ ] **Step 1: Add the queue-push call**

```ts
// lib/spotify/queue.ts
export async function pushToQueue(accessToken: string, spotifyTrackId: string, fetchImpl: typeof fetch = fetch) {
  const url = `https://api.spotify.com/v1/me/player/queue?uri=spotify:track:${spotifyTrackId}`
  const response = await fetchImpl(url, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } })
  if (response.status === 404) throw new Error('NO_ACTIVE_DEVICE: no active Spotify playback device')
  if (!response.ok) throw new Error(`Spotify queue push failed: ${response.status}`)
}
```

- [ ] **Step 2: Add accept/reject to the song requests data layer**

```ts
// lib/db/songRequests.ts (append)
export async function acceptRequest(requestId: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('song_requests').update({ status: 'accepted' }).eq('id', requestId)
  if (error) throw error
}

export async function rejectRequest(requestId: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('song_requests').update({ status: 'rejected' }).eq('id', requestId)
  if (error) throw error
}
```

- [ ] **Step 3: Add the accept/reject API routes**

```ts
// app/api/requests/[requestId]/accept/route.ts
import { createClient } from '@/lib/supabase/serverClient'
import { getValidAccessToken } from '@/lib/db/djSpotifyTokens'
import { pushToQueue } from '@/lib/spotify/queue'
import { acceptRequest } from '@/lib/db/songRequests'

export async function POST(request: Request, { params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params
  const { djUserId, spotifyTrackId } = await request.json()

  const token = await getValidAccessToken(djUserId)
  if (!token) return Response.json({ error: 'RECONNECT_SPOTIFY' }, { status: 409 })

  try {
    await pushToQueue(token, spotifyTrackId)
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('NO_ACTIVE_DEVICE')) {
      return Response.json({ error: 'NO_ACTIVE_DEVICE' }, { status: 409 })
    }
    throw err
  }

  await acceptRequest(requestId)
  return Response.json({ ok: true })
}
```

```ts
// app/api/requests/[requestId]/reject/route.ts
import { rejectRequest } from '@/lib/db/songRequests'

export async function POST(_request: Request, { params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params
  await rejectRequest(requestId)
  return Response.json({ ok: true })
}
```

- [ ] **Step 4: Add the DJ queue page and client**

`app/dj/[eventId]/queue/page.tsx`: get the authenticated DJ via `createClient()` + `supabase.auth.getUser()` (redirect to `/dj/login` if absent, same guard as the trivia app's `/dj` page) to obtain `djUserId`, load `listPendingRequestsForEvent(eventId)` + `listVotesForEvent(eventId)`, pass to `rankRequests()`, and pass `djUserId` plus the ranked requests to `QueueControl`.

`app/dj/[eventId]/queue/QueueControl.tsx` (`'use client'`, props include `djUserId: string`): subscribe to `postgres_changes` on `song_requests`/`request_votes` filtered by the event (same subscribe/refetch pattern as the trivia app's `SessionControl`), render the ranked list, and on "Accept" call `POST /api/requests/[id]/accept` with `{ djUserId, spotifyTrackId }` (`spotifyTrackId` from that row's `spotifyTrackId` field). On a `409 NO_ACTIVE_DEVICE` response, show "Start playback on a device first" inline on that row rather than a generic error; on `409 RECONNECT_SPOTIFY`, show a "Reconnect Spotify" link to `/dj/spotify/connect`. On "Reject" call `POST /api/requests/[id]/reject`.

- [ ] **Step 5: Manually verify the no-device and expired-token paths**

With no Spotify playback active anywhere, accept a request.
Expected: row shows "Start playback on a device first"; `song_requests.status` for that row is still `pending` — confirms the Review Focus scenario.

Manually expire a DJ's `dj_spotify_tokens.expires_at` to the past, then accept a request.
Expected: request succeeds via a transparent refresh (check `dj_spotify_tokens.access_token` changed) — confirms the Review Focus scenario on refresh.

- [ ] **Step 6: Commit**

```bash
git add lib/spotify/queue.ts lib/db/songRequests.ts "app/dj/[eventId]/queue" app/api/requests
git commit -m "feat: wire DJ accept/reject to Spotify queue push"
```

---

### Task 8: Spotify queue snapshot poller + "played" transition

**Files:**
- Create: `lib/domain/queueSnapshot.ts`
- Test: `lib/domain/queueSnapshot.test.ts`
- Create: `lib/db/spotifyQueueSnapshot.ts`
- Create: `app/api/dj/[eventId]/queue-snapshot/route.ts`
- Modify: `app/dj/[eventId]/queue/QueueControl.tsx` (start the poll while mounted)
- Modify: `lib/db/songRequests.ts` (add `markPlayed`, `listAcceptedRequestsForEvent`)

**Interfaces:**
- Consumes: `getValidAccessToken()` from Task 4.
- Produces: `mapQueueResponse(raw: unknown): { nowPlaying: { id: string; title: string; artist: string } | null; queue: Array<{ id: string; title: string; artist: string }> }` (pure mapping from Spotify's raw `/me/player/queue` shape). `readQueue(accessToken: string, fetchImpl?: typeof fetch): Promise<ReturnType<typeof mapQueueResponse>>`. `saveSnapshot(eventId: string, snapshot: ReturnType<typeof mapQueueResponse>): Promise<void>` — relied on by Task 9's display panel.

- [ ] **Step 1: Write the failing test for the pure mapping**

```ts
// lib/domain/queueSnapshot.test.ts
import { describe, it, expect } from 'vitest'
import { mapQueueResponse } from './queueSnapshot'

describe('mapQueueResponse', () => {
  it('maps currently playing and queued tracks', () => {
    const raw = {
      currently_playing: { id: 't1', name: 'Song A', artists: [{ name: 'Artist A' }] },
      queue: [{ id: 't2', name: 'Song B', artists: [{ name: 'Artist B' }] }],
    }
    expect(mapQueueResponse(raw)).toEqual({
      nowPlaying: { id: 't1', title: 'Song A', artist: 'Artist A' },
      queue: [{ id: 't2', title: 'Song B', artist: 'Artist B' }],
    })
  })

  it('returns null nowPlaying and empty queue when nothing is playing', () => {
    expect(mapQueueResponse({ currently_playing: null, queue: [] })).toEqual({ nowPlaying: null, queue: [] })
  })
})
```

- [ ] **Step 2: Run test to verify it fails, then implement `mapQueueResponse(raw)` in `lib/domain/queueSnapshot.ts`**

Map `currently_playing` (nullable) to `{ id, title: name, artist: artists[0].name }` or `null`; map each `queue` entry the same way.
Run: `npx vitest run lib/domain/queueSnapshot.test.ts` — Expected: PASS (2 tests).

- [ ] **Step 3: Add the Spotify read call and snapshot data layer**

```ts
// lib/spotify/queue.ts (append)
import { mapQueueResponse } from '@/lib/domain/queueSnapshot'

export async function readQueue(accessToken: string, fetchImpl: typeof fetch = fetch) {
  const response = await fetchImpl('https://api.spotify.com/v1/me/player/queue', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) throw new Error(`Spotify queue read failed: ${response.status}`)
  return mapQueueResponse(await response.json())
}
```

```ts
// lib/db/spotifyQueueSnapshot.ts
import { createClient } from '@/lib/supabase/serverClient'

export async function saveSnapshot(eventId: string, snapshot: { nowPlaying: unknown; queue: unknown }) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('spotify_queue_snapshot')
    .upsert({ event_id: eventId, now_playing: snapshot.nowPlaying, queue: snapshot.queue, fetched_at: new Date().toISOString() })
  if (error) throw error
}
```

- [ ] **Step 4: Add the poll-trigger route and the "played" transition**

```ts
// app/api/dj/[eventId]/queue-snapshot/route.ts
import { getValidAccessToken } from '@/lib/db/djSpotifyTokens'
import { readQueue } from '@/lib/spotify/queue'
import { saveSnapshot } from '@/lib/db/spotifyQueueSnapshot'
import { markPlayedIfNowPlaying } from '@/lib/db/songRequests'

export async function POST(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const { djUserId } = await request.json()
  const token = await getValidAccessToken(djUserId)
  if (!token) return Response.json({ error: 'RECONNECT_SPOTIFY' }, { status: 409 })

  const snapshot = await readQueue(token)
  await saveSnapshot(eventId, snapshot)
  if (snapshot.nowPlaying) await markPlayedIfNowPlaying(eventId, snapshot.nowPlaying.id)
  return Response.json({ ok: true })
}
```

```ts
// lib/db/songRequests.ts (append)
export async function markPlayedIfNowPlaying(eventId: string, spotifyTrackId: string) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('song_requests')
    .update({ status: 'played' })
    .eq('event_id', eventId)
    .eq('spotify_track_id', spotifyTrackId)
    .eq('status', 'accepted')
  if (error) throw error
}
```

- [ ] **Step 5: Start the poll from `QueueControl`**

In `app/dj/[eventId]/queue/page.tsx`, add a one-off query (`supabase.from('events').select('spotify_queue_public').eq('id', eventId).single()`) and pass the result as a new `spotifyQueuePublic: boolean` prop to `QueueControl`. In `QueueControl.tsx`, add a `useEffect` that, only while that prop is true, calls `POST /api/dj/[eventId]/queue-snapshot` with the existing `djUserId` prop every 3000ms via `setInterval`, clearing it on unmount — same mount-lifetime pattern as the trivia app's realtime subscription cleanup. (Task 9 adds the write side of this same column via `lib/db/eventsSpotifySettings.ts`; this read is a plain inline query rather than a forward reference to that file.)

- [ ] **Step 6: Manually verify**

With `spotify_queue_public` true and a DJ accepting requests while actual Spotify playback advances, watch `spotify_queue_snapshot.fetched_at` update roughly every 3 seconds and `song_requests.status` move `accepted` -> `played` once Spotify reports that track as `currently_playing`.

- [ ] **Step 7: Commit**

```bash
git add lib/domain/queueSnapshot.ts lib/domain/queueSnapshot.test.ts lib/spotify/queue.ts lib/db/spotifyQueueSnapshot.ts lib/db/songRequests.ts app/api/dj "app/dj/[eventId]/queue/QueueControl.tsx"
git commit -m "feat: add Spotify queue snapshot poller and played-status transition"
```

---

### Task 9: Display route — ranked list + public queue mirror + toggle

**Files:**
- Create: `app/display/[sessionCode]/page.tsx`
- Create: `app/display/[sessionCode]/DisplayClient.tsx`
- Create: `lib/db/eventsSpotifySettings.ts`
- Modify: `app/dj/[eventId]/page.tsx` (add the `spotify_queue_public` toggle)

**Interfaces:**
- Consumes: `getEventByJoinCode()` from Task 6, `listPendingRequestsForEvent()`/`listVotesForEvent()` from Task 6, `rankRequests()` from Task 5.
- Produces: `setSpotifyQueuePublic(eventId: string, isPublic: boolean): Promise<void>` — nothing else consumed by later tasks; this is the final route for v1.

- [ ] **Step 1: Add the settings data layer and DJ toggle**

```ts
// lib/db/eventsSpotifySettings.ts
import { createClient } from '@/lib/supabase/serverClient'

export async function setSpotifyQueuePublic(eventId: string, isPublic: boolean) {
  const supabase = await createClient()
  const { error } = await supabase.from('events').update({ spotify_queue_public: isPublic }).eq('id', eventId)
  if (error) throw error
}
```

Add a server-action-backed checkbox to `app/dj/[eventId]/page.tsx`, calling `setSpotifyQueuePublic`, following the same inline-form-action pattern as the trivia app's `addTableAction`.

- [ ] **Step 2: Add the display page and client**

`app/display/[sessionCode]/page.tsx`: resolve `getEventByJoinCode(sessionCode)` (render "Session not found" if `null`), load `listPendingRequestsForEvent`/`listVotesForEvent`, pass `event.spotifyQueuePublic` and the ranked list to `DisplayClient`.

`app/display/[sessionCode]/DisplayClient.tsx` (`'use client'`): subscribe to `postgres_changes` on `song_requests`/`request_votes` (recompute the ranked list via `rankRequests`, same subscribe-and-refetch pattern as the trivia app's `DisplayClient`) and, only when `spotifyQueuePublic` is true, also subscribe to `spotify_queue_snapshot` filtered by `event_id` and render its `now_playing`/`queue` as a "Now Playing / Up Next" strip above the ranked list.

- [ ] **Step 3: Manually verify the toggle's live effect and the full three-way sync**

With `/display/<joinCode>` open, toggle `spotify_queue_public` off from `/dj/<eventId>`.
Expected: the Now Playing/Up Next strip disappears from `/display` on the next realtime push; the ranked pending-request list keeps updating as before — confirms the Review Focus scenario.

Then open `/play/<joinCode>`, `/dj/<eventId>/queue`, and `/display/<joinCode>` side by side: submit/vote on `/play`, confirm the ranked list updates on both `/dj` and `/display`; accept a request on `/dj`, confirm it drops off the ranked list everywhere and (with the toggle on) appears in the Now Playing/Up Next strip once Spotify actually queues it.

- [ ] **Step 4: Commit**

```bash
git add lib/db/eventsSpotifySettings.ts "app/dj/[eventId]/page.tsx" "app/display/[sessionCode]"
git commit -m "feat: add public display route with ranked requests and Spotify queue mirror"
```

---

### Task 10: End-to-end manual verification pass

**Files:** none (verification only, no code changes)

- [ ] **Step 1: Run through the full Review Focus list against a real local Supabase instance and a real Spotify Premium account**

With `supabase start`, `npm run dev`, and a connected DJ Spotify account, manually confirm each of the five Review Focus scenarios holds against the live app, not just unit tests:
1. Two tables request the same song → one `song_requests` row, two `request_votes` rows.
2. DJ accepts with no active Spotify device → "Start playback on a device first" shown, request stays `pending`.
3. DJ's token expires mid-event → accept still succeeds via transparent refresh; refresh-failure path shows a "Reconnect Spotify" prompt.
4. Same table votes twice on the same request from two phones → `request_votes` has exactly one row for that pair.
5. DJ toggles `spotify_queue_public` off mid-event → Now Playing/Up Next strip disappears from `/display`, ranked list keeps working.

- [ ] **Step 2: Record results**

If any scenario fails, file it as a fix task before considering v1 done — do not relax the Review Focus list to match broken behavior.
