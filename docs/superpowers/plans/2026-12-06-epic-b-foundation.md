# Epic B foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Shared Epic B groundwork: `SongRef`, song matching, event song lists with a do-not-play flag in the DJ queue, account templates, and the Planning tab.

**Architecture:** Pure domain modules in `lib/domain` (Vitest first), thin `lib/db` loaders that take or create a Supabase client, numbered migrations with owner-only RLS, and DJ UI under `app/dj/[eventId]/(tabs)/planning`. Rows hold anything queried or reordered; flexible parts are zod-checked jsonb whose parse never throws.

**Tech Stack:** Next 16 App Router, Supabase (Postgres, RLS, Realtime), zod 4, `@dnd-kit/sortable`, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-06-epic-b-foundation-design.md`

## Global Constraints

- Read `node_modules/next/dist/docs` before writing route or server-action code (AGENTS.md).
- Each schema change is a numbered migration in `supabase/migrations`, starting at `0052`.
- Every new table: RLS on, owning-DJ policy `event_id in (select id from events where dj_user_id = (select auth.uid()))` (or `dj_user_id = (select auth.uid())`), explicit grants to `authenticated` and `service_role`, nothing to `anon`.
- zod parses never throw: `.catch()` per field; invalid list entries are dropped, not fatal.
- UI and routes depend on `MusicCatalog` / `SongRef`, never on `lib/spotify` directly.
- Colors come from design tokens only.
- Business logic doesn't merge without Vitest coverage.

## Review Focus

- A song with an ISRC on one side and none on the other (a request for a free-text do-not-play entry) must still match on title and artist. Pinned by a `sameSong` test.
- A do-not-play song added while the DJ queue is open should flag after the window regains focus. Pinned by the Playwright test.
- A `planning_templates` row whose `body` fails its schema must not crash the template list. Pinned by a `parseTemplates` test.
- Two DJ-added free-text entries of the same song: the add form refuses the second with "Already on this list". Pinned by a `findDuplicate` test.
- Reordering a song list must survive a swap of two adjacent rows (the 0011/0012 deferred-constraint bug). Pinned by the reorder RPC using one statement, plus the e2e reorder.

---

### Task 1: `SongRef`

**Files:**
- Create: `lib/domain/songRef.ts`
- Test: `lib/domain/songRef.test.ts`

**Interfaces:**
- Consumes: `Track` from `lib/domain/musicCatalog.ts`.
- Produces:
  - `type SongRef = { title: string; artist: string; isrc: string | null; provider: string | null; providerTrackId: string | null; albumArtUrl: string | null }`
  - `songRefSchema` (zod)
  - `parseSongRef(raw: unknown): SongRef | null`
  - `songRefFromTrack(track: Track): SongRef`
  - `freeTextSong(title: string, artist: string): SongRef`
  - `songRefFromRequest(r: { spotifyTrackId: string; isrc: string | null; title: string; artist: string; albumArtUrl: string | null }): SongRef` (provider `'spotify'`)

- [ ] **Step 1: Write failing tests:** `parseSongRef` returns `null` for `null`, `{}`, `{ title: '' , artist: 'x' }` and a non-object. It accepts a free-text shape (nullables missing become `null`). It round-trips `songRefFromTrack(track)`. `freeTextSong(' At Last ', 'Etta James')` trims.
- [ ] **Step 2:** `npx vitest run lib/domain/songRef.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement.** `title` and `artist` are non-empty trimmed strings (required). The rest are nullable and default to `null`.
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5:** Commit `feat: SongRef domain type`.

### Task 2: `sameSong`

**Files:**
- Create: `lib/domain/songMatch.ts`
- Test: `lib/domain/songMatch.test.ts`

**Interfaces:**
- Consumes: `SongRef`.
- Produces:
  - `normalizeSongText(s: string): string`
  - `sameSong(a: SongRef, b: SongRef): boolean`
  - `findDuplicate(list: SongRef[], song: SongRef): SongRef | null`

- [ ] **Step 1: Write a failing table test.**
  - Matches:
    - same ISRC with different titles
    - same `provider` and `providerTrackId`
    - `"Crazy In Love (feat. JAY-Z)"` / `"Beyoncé"` vs `"crazy in love"` / `"Beyonce"`
    - `"Mr. Brightside - Radio Edit"` vs `"Mr Brightside"`
    - `"September (Remastered 2011)"` vs `"September"`
    - ISRC on one side only, falling back to text
  - Non-matches:
    - both ISRCs present but different, even with an identical title (stop there, no text fallback)
    - `"Love Story"` by Taylor Swift vs by Indila
    - `"Shout"` vs `"Shout Out"`
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement.** Precedence:
  1. If both have an ISRC, compare ISRCs only.
  2. Else if both have provider and track ID, compare those only.
  3. Else compare normalized title and normalized artist.

  Normalizing: NFKD, strip combining marks, lowercase. Remove `(feat. …)`, `(ft. …)` and `feat./ft.` tails. Remove trailing `( … )` / `[ … ]` groups and ` - …` suffixes. Strip punctuation and collapse whitespace.
- [ ] **Step 4:** Run it. Expected: PASS.
- [ ] **Step 5:** Commit `feat: song matching`.

### Task 3: `updated_at` trigger and `event_songs`

**Files:**
- Create: `supabase/migrations/0052_event_songs.sql`
- Create: `lib/domain/songLists.ts`, `lib/domain/songLists.test.ts`
- Create: `lib/db/eventSongs.ts`

**Interfaces:**
- Produces (SQL):
  - `public.set_updated_at()` trigger function, reused by B1 and B2.
  - Table `event_songs(id uuid pk, event_id uuid fk cascade, list text check in ('must_play','do_not_play'), song jsonb not null, isrc text, note text, source text not null default 'dj' check in ('dj','client'), position int not null, created_at, updated_at)`.
  - Unique index `(event_id, list, isrc) where isrc is not null`.
  - Index `(event_id, list, position)`.
  - `reorder_event_songs(p_event_id uuid, p_list text, p_ids uuid[])`: security invoker, one statement, following 0012.
- Produces (TS):
  - `type SongListKey = 'must_play' | 'do_not_play'`
  - `type EventSong = { id: string; list: SongListKey; song: SongRef; note: string | null; source: 'dj' | 'client'; position: number }`
  - `parseEventSongRows(rows: unknown[]): EventSong[]`, which drops rows whose `song` fails `parseSongRef`.
  - `lib/db/eventSongs.ts`:
    - `listEventSongs(supabase: SupabaseClient, eventId: string, list?: SongListKey): Promise<EventSong[]>`
    - `addEventSong(eventId, list, song: SongRef, note: string | null, source: 'dj' | 'client'): Promise<{ id: string } | { error: 'DUPLICATE' }>`. It sets `isrc` from `song.isrc` and `position` to the max plus 1, and maps unique violation `23505` to `DUPLICATE`.
    - `removeEventSong(id)`, `updateEventSongNote(id, note)`, `reorderEventSongs(eventId, list, ids)`

- [ ] **Step 1: Write failing tests** for `parseEventSongRows`: a bad `song` row is dropped, the order follows `position`, and an unknown `source` is dropped.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Write the migration, the domain parser and the db functions. `listEventSongs` takes a client, so the browser queue can call it (as `loadRankedRequests` does).
- [ ] **Step 4:** `supabase db reset` applies cleanly, then `npx vitest run lib/domain/songLists.test.ts` passes.
- [ ] **Step 5:** Commit `feat: event song lists`.

### Task 4: Planning tab with the Songs section

**Files:**
- Create: `app/dj/[eventId]/(tabs)/planning/page.tsx`
- Create: `app/dj/[eventId]/(tabs)/planning/SongsSection.tsx` (client)
- Create: `components/SongPicker.tsx` (client, shared by the DJ Planning tab and B2's couple page, so it lives outside the DJ route folder)
- Create: `app/api/dj/[eventId]/songs/route.ts` (POST add)
- Create: `app/api/dj/[eventId]/songs/[songId]/route.ts` (PATCH note, DELETE)
- Create: `app/api/dj/[eventId]/songs/reorder/route.ts` (PATCH)
- Modify: `app/dj/[eventId]/(tabs)/layout.tsx` (tab list)
- Test: `e2e/planning-songs.spec.ts`

**Interfaces:**
- Consumes: Task 3's db functions, `/api/music/search`, `findDuplicate`.
- Produces: `<SongPicker onPick={(song: SongRef) => void} placeholder?: string />`. It searches `/api/music/search` (debounced), and "Use as typed" yields `freeTextSong`.

- [ ] **Step 1: Write a failing Playwright test.**
  1. The DJ opens `/dj/{id}/planning` and sees a "Songs" heading.
  2. They add "Shout" free text to Do not play.
  3. Adding it again shows "Already on this list".
  4. They add two must-play songs, drag the second above the first, and the order persists after reload.
- [ ] **Step 2:** `npx playwright test e2e/planning-songs.spec.ts`. Expected: FAIL.
- [ ] **Step 3:** Insert the tab `{ key: 'planning', label: 'Planning', href: \`/dj/${eventId}/planning\` }` after Guests, always visible.
  - Routes follow the trivia reorder route's auth shape: 401 when unauthenticated, 404 when the event isn't the DJ's.
  - POST validates its body with `songRefSchema`, returns 409 `DUPLICATE` from the db, and also returns 409 when `findDuplicate` finds a free-text match among the current list.
  - The page lays out sections in order, with placeholders for Run of show and Questionnaire until B1 and B2 land: Run of show, Questionnaire, Songs.
- [ ] **Step 4:** Rerun Playwright. Expected: PASS.
- [ ] **Step 5:** Commit `feat: planning tab with song lists`.

### Task 5: Do-not-play flag in the DJ queue

**Files:**
- Create: `lib/domain/doNotPlay.ts`, `lib/domain/doNotPlay.test.ts`
- Modify: `lib/db/rankedRequests.ts` (select `isrc`; add `isrc` to the mapped request)
- Modify: `lib/domain/requestRanking.ts` (`isrc: string | null` on the request type)
- Modify: `app/dj/[eventId]/requests/QueueControl.tsx`, `app/dj/[eventId]/requests/page.tsx`
- Test: `e2e/planning-songs.spec.ts` (new case)

**Interfaces:**
- Consumes: `songRefFromRequest`, `sameSong`, `listEventSongs`.
- Produces: `flagDoNotPlay<R extends { id: string; spotifyTrackId: string; isrc: string | null; title: string; artist: string; albumArtUrl: string | null }>(requests: R[], doNotPlay: EventSong[]): Map<string, { note: string | null }>`

- [ ] **Step 1: Write failing tests:** the request is flagged by ISRC, and by text when the entry is free text. The flag carries the entry's note, and an empty list gives an empty map.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement and wire.**
  - The page passes the initial do-not-play rows as a prop.
  - `QueueControl` keeps them in state, refetches them with the browser client on `window` `focus`, and computes flags with `flagDoNotPlay` on every render of the ranked list.
  - A flagged row shows a "Do not play" badge plus the note.
  - No status change.
- [ ] **Step 4: Add the e2e case and run it.**
  1. Seed a pending request for a track.
  2. Add the same track to Do not play in another tab.
  3. Focus the queue tab.
  4. The badge is visible.

  Expected: PASS.
- [ ] **Step 5:** Commit `feat: flag do-not-play requests in DJ queue`.

### Task 6: Account templates

**Files:**
- Create: `supabase/migrations/0053_planning_templates.sql`
- Create: `lib/domain/planningTemplates.ts`, `lib/domain/planningTemplates.test.ts`
- Create: `lib/db/planningTemplates.ts`
- Modify: `app/dj/account/page.tsx` (Templates section, rename and delete via server actions)

**Interfaces:**
- Produces (SQL): `planning_templates(id uuid pk, dj_user_id uuid fk auth.users cascade, kind text check in ('run_of_show','questionnaire'), name text not null check (char_length(name) between 1 and 80), body jsonb not null, created_at, updated_at)`, with the Task 3 trigger and owner-only RLS.
- Produces (TS):
  - `type TemplateKind = 'run_of_show' | 'questionnaire'`
  - `type PlanningTemplate<B> = { id: string | null; kind: TemplateKind; name: string; body: B; builtIn: boolean }`
  - `parseTemplates<B>(rows: unknown[], kind: TemplateKind, bodySchema: z.ZodType<B>): PlanningTemplate<B>[]`. It skips and `console.error`s invalid rows.
  - `templatesFor<B>(builtIns: PlanningTemplate<B>[], saved: PlanningTemplate<B>[]): PlanningTemplate<B>[]`, built-in first.
  - `lib/db/planningTemplates.ts`:
    - `listTemplates(kind): Promise<unknown[]>`
    - `saveTemplate(kind, name, body): Promise<{ id: string }>`
    - `renameTemplate(id, name)`
    - `deleteTemplate(id)`

- [ ] **Step 1: Write failing tests:** a row with a body that fails the schema is skipped while the others survive, a wrong `kind` is skipped, and `templatesFor` orders built-in first.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement the migration, the domain code, the db code, and the account section. The account section lists templates grouped by kind; it shows "No saved templates yet" when empty.
- [ ] **Step 4:** `supabase db reset`, then `npx vitest run lib/domain/planningTemplates.test.ts`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: account planning templates`.

### Task 7: Verify

- [ ] `npm run test`, `npm run lint`, `npm run build` and `npm run test:e2e` all pass.
- [ ] Deploy note in the PR: apply `0052`–`0053` before deploying the code.
