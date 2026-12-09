# B3 Playlist export Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Export tab produces a CSV, a printable song list and a private Spotify playlist from the run of show, song lists and approved pre-event requests.

**Architecture:**
- A pure `buildSongExport` assembles one ordered, de-duplicated list.
- CSV and print render it.
- A `PlaylistExporter` domain interface, with a Spotify implementation in `lib/spotify`, creates playlists.
- `dj_spotify_tokens.scope` records granted scopes, so the UI knows when to ask the DJ to reconnect.

**Tech Stack:** Next 16 App Router route handlers, Supabase, Spotify Web API, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-06-b3-playlist-export-design.md`. Requires the foundation, B1 and B2 plans.

## Global Constraints

- All of the foundation plan's Global Constraints apply.
- Section order: run-of-show songs (item order), then must-play (list order), then approved pre-event requests (`pre_event = true`, status `accepted` or `played`, most-voted first), then do-not-play.
- Do-not-play is never sent to a playlist.
- CSV columns, in order: `section,order,moment,planned_time,title,artist,isrc,note,source`. UTF-8 with BOM, RFC 4180 quoting, CRLF line endings.
- A cell starting with `=`, `+`, `-` or `@` gets a leading `'`.
- Spotify scopes become `user-read-playback-state user-modify-playback-state playlist-modify-private`.
- Playlist name: `<event name> — Run of show`, private, newly created on each export.
- Playlist items go to `/v1/playlists/{id}/items`, never `/tracks`.
- The reconnect copy is exactly "Reconnect Spotify to export playlists." A 403 has its own copy: "Spotify refused this account. It may need to be added to the app's allowed users. If it already is, reconnect Spotify and try again."

## Review Focus

- **A title containing a comma, a quote and a newline** (from a couple's free-text song): the CSV must stay one row per song. Pinned in the `toCsv` tests.
- **An event with no songs at all:** the CSV has just the header, and the print page says "No songs yet". The Spotify button is disabled with "Nothing to export". Pinned in the `buildSongExport` and e2e tests.
- **More than 100 Spotify-matched songs:** Spotify's add-items endpoint takes at most 100 URIs per call, so add in batches. Pinned in the exporter test with 150 songs.
- **The DJ's Spotify token expired mid-export:** the export uses the existing refresh path (`lib/db/djSpotifyTokens.ts`) before calling, and a 401 after refresh shows the reconnect copy. If the playlist already exists, the message also says an incomplete playlist may be in Spotify. Pinned in the exporter test.
- **An event name with characters invalid in file names** (`/`, `:`, emoji): the `Content-Disposition` filename is sanitized ASCII with a `filename*` UTF-8 form. Pinned in the `csvFileName` tests.

---

### Task 0: Spotify OAuth `state` hardening

**Files:**
- Create: `lib/domain/oauthState.ts`, `lib/domain/oauthState.test.ts`
- Modify: `app/dj/spotify/connect/route.ts`, `app/dj/spotify/callback/route.ts`

**Interfaces:**
- Produces: `generateOAuthState(): string` (32 random bytes, base64url) and `statesMatch(cookie: string | undefined, param: string | null): boolean` (false when either is missing; constant-time compare).

- [ ] **Step 1: Write failing tests:** two states differ; match is true only for identical non-empty values; missing cookie or param is false.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Connect sets cookie `spotify_oauth_state` (httpOnly, sameSite lax, secure in production, path `/dj/spotify`, maxAge 600) and sends the same value as `state`. Callback requires a signed-in user, checks the cookie against `state`, deletes the cookie, and saves tokens for the session user's ID. A mismatch redirects to `/dj?spotify=error&reason=bad_state` without calling Spotify.
- [ ] **Step 4:** Unit tests pass, plus an e2e: a callback with a forged `state` redirects with `reason=bad_state` and writes no token row.
- [ ] **Step 5:** Commit `fix: verify Spotify OAuth state against a cookie`.

### Task 1: Export list assembly

**Files:**
- Create: `lib/domain/songExport.ts`
- Test: `lib/domain/songExport.test.ts`

**Interfaces:**
- Consumes: `RunOfShowItem`, `EventSong`, `SongRef`, `songRefFromRequest`, `formatPlannedMinutes`. Not `sameSong` (see the spec: it merges remixes and live versions).
- Produces:
  - `type ExportSection = 'run_of_show' | 'must_play' | 'requests' | 'do_not_play'`
  - `type ExportRow = { section: ExportSection; order: number; moment: string | null; plannedTime: string | null; song: SongRef; note: string | null; source: 'dj' | 'client' | 'guest' }`
  - `buildSongExport(input: { items: RunOfShowItem[]; songs: EventSong[]; requests: { song: SongRef; votes: number; requestedAt: string }[] }): ExportRow[]`
  - `playlistSongs(rows: ExportRow[]): SongRef[]`, which excludes `do_not_play`

- [ ] **Step 1: Write failing tests.**
  - The sections come out in the order above.
  - Items without a song are skipped.
  - A must-play song with the same ISRC (any case), the same provider track ID, or identical title and artist (ignoring case and spacing) as a run-of-show song is dropped, keeping the first.
  - "Song", "Song (David Guetta Remix)", "Song - Acoustic" and "Song (Live)" with different ISRCs and track IDs are all kept.
  - Requests are sorted by votes descending, then `requestedAt`.
  - Do-not-play rows keep their order but are excluded by `playlistSongs`.
  - `order` restarts at 1 in each section.
  - Empty input gives `[]`.
- [ ] **Step 2:** `npx vitest run lib/domain/songExport.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. De-duplication applies across the playable sections only. A do-not-play song is still listed in its own section.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: song export assembly`.

### Task 2: CSV and the download route

**Files:**
- Create: `lib/domain/csv.ts`, `lib/domain/csv.test.ts`
- Create: `lib/db/songExport.ts` (loads items, songs and approved pre-event requests with vote counts)
- Create: `app/api/dj/[eventId]/export/songs.csv/route.ts`

**Interfaces:**
- Produces:
  - `toCsv(rows: ExportRow[]): string` (BOM + header + rows)
  - `csvCell(value: string | number | null): string`
  - `csvFileName(eventName: string): { ascii: string; utf8: string }` (`<name>-songs.csv`)
  - `loadSongExportInput(supabase, eventId): Promise<Parameters<typeof buildSongExport>[0]>`
- The route is DJ-only (401/404 as in the trivia routes). It returns `text/csv; charset=utf-8` with `Content-Disposition: attachment; filename="<ascii>"; filename*=UTF-8''<utf8>`.

- [ ] **Step 1: Write failing tests.**
  - `csvCell('a,"b"\nc')` gives `"a,""b""\nc"` (quoted).
  - `csvCell('=SUM(A1)')` gives `'=SUM(A1)`.
  - `csvCell('-')` gives `'-`.
  - `csvCell(null)` gives an empty string.
  - `toCsv([])` is exactly `"﻿section,order,moment,planned_time,title,artist,isrc,note,source\r\n"`.
  - `csvFileName('Priya & Dev: 2027 💍')` gives an ASCII form with only `[A-Za-z0-9._-]`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement the CSV helpers, the loader and the route.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: song CSV export`.

### Task 3: Spotify scope tracking and `PlaylistExporter`

**Files:**
- Create: `supabase/migrations/0060_spotify_token_scope.sql` (`alter table dj_spotify_tokens add column scope text`)
- Create: `lib/domain/playlistExporter.ts`
- Create: `lib/spotify/playlist.ts`, `lib/spotify/playlist.test.ts`
- Modify: `lib/spotify/oauth.ts` (`SCOPES`; return `scope` from the token exchange and the refresh)
- Modify: `lib/db/djSpotifyTokens.ts` (persist `scope`; add `getGrantedScopes(djUserId): Promise<string[] | null>`)
- Modify: `lib/spotify/*.test.ts` that assert the scope string or the token shape

**Interfaces:**
- Produces:
  - `interface PlaylistExporter { createPlaylist(name: string, songs: SongRef[]): Promise<PlaylistResult> }`
  - `type PlaylistResult = { status: 'ok'; url: string; exported: number; skipped: SongRef[] } | { status: 'reconnect'; incomplete?: true } | { status: 'not_allowed'; incomplete?: true } | { status: 'failed' }`
  - `hasPlaylistScope(scopes: string[] | null): boolean`
  - `spotifyPlaylistExporter(getAccessToken: () => Promise<string | null>, fetchImpl?: typeof fetch): PlaylistExporter`

- [ ] **Step 1: Write failing tests** with a fetch stub.
  - It creates the playlist with `POST /v1/me/playlists` and `{ name, public: false }`.
  - It adds 150 songs in two calls (100 and 50) to `POST /v1/playlists/{id}/items` with `{ uris }`.
  - Songs without `provider === 'spotify'` and a `providerTrackId` come back in `skipped`.
  - A 401 gives `{ status: 'reconnect' }`, a 403 gives `{ status: 'not_allowed' }`, and a 500 gives `{ status: 'failed' }`. A null token gives `reconnect`; a token getter that throws gives `failed`.
  - `hasPlaylistScope(null)` is false; `hasPlaylistScope(['playlist-modify-private'])` is true.
  - The updated oauth test asserts the new scope string.
- [ ] **Step 2:** `npx vitest run lib/spotify`. Expected: FAIL.
- [ ] **Step 3:** Implement. Token refresh keeps the stored `scope` when the refresh response omits it.
- [ ] **Step 4:** `supabase db reset` and the Vitest run pass.
- [ ] **Step 5:** Commit `feat: Spotify playlist exporter`.

### Task 4: Export tab and printable list

**Files:**
- Modify: `app/dj/[eventId]/(tabs)/export/page.tsx` (replace the stub)
- Create: `app/dj/[eventId]/(tabs)/export/SpotifyExportButton.tsx` (client, calls a server action)
- Create: `app/dj/[eventId]/export/print/page.tsx`
- Test: `e2e/export.spec.ts`

**Interfaces:**
- Consumes: `loadSongExportInput`, `buildSongExport`, `playlistSongs`, `getGrantedScopes`, `hasPlaylistScope`, `spotifyPlaylistExporter`, the access-token getter in `lib/db/djSpotifyTokens.ts`.
- Produces: the server action `exportToSpotify(eventId): Promise<PlaylistResult>`.

- [ ] **Step 1: Write a failing Playwright test.**
  1. Seed one run-of-show song, one must-play, one do-not-play, and an accepted pre-event request.
  2. The Export tab shows the counts per section.
  3. "Download CSV": the download's first line is the header, and its row order matches the sections.
  4. "Printable list" shows all four sections with checkboxes.
  5. An empty event shows "No songs yet" on print, and the Spotify button is disabled with "Nothing to export".
  6. Without a Spotify connection, the button reads "Connect Spotify". (The Spotify API itself isn't called in e2e; the exporter is unit-tested.)
- [ ] **Step 2:** `npx playwright test e2e/export.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Button states:
  - not connected: "Connect Spotify" (to the existing connect route)
  - connected without the scope: "Reconnect Spotify to export playlists."
  - otherwise: "Create Spotify playlist"

  The result shows a link to the playlist and the skipped songs by name. A note under the button: "Each connected DJ uses one of the app's 5 Spotify development seats." The print page is noindex, with print CSS.
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5:** Commit `feat: export tab`.

### Task 5: Verify

- [ ] `npm run test`, `npm run lint`, `npm run build` and `npm run test:e2e` all pass.
- [ ] Manual: with a connected DJ who reconnected with the new scope, create a playlist and confirm it's private, in section order, and lists skipped free-text songs.
- [ ] Deploy note: apply `0060` and `0061` before deploying. Existing DJs see the reconnect prompt only when exporting.
