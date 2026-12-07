# Epic B foundation

Source: [Guest Experience & Branding Backlog](https://claude.ai/artifact/EHvSFwJhDBmj9ZcQoWMpS9), Epic B.
Followed by: [B1](2026-12-06-b1-run-of-show-design.md), [B2](2026-12-06-b2-client-questionnaire-design.md), [B3](2026-12-06-b3-playlist-export-design.md).

## Intent

Epic B gives the DJ the planning tools they already keep by hand: the run of show (B1), the couple's planning questionnaire (B2) and exports for crate prep (B3). Like Epic A it is an MVP to demo to a working DJ and collect feedback, built by one Claude-assisted engineer with no deadline.

B2 writes into B1 and B3 reads both, so this foundation covers only what at least two of them share: how a song is stored, the event's song lists, account-level templates and the "Planning" home in the DJ portal.

## Goals

- A song saved anywhere in Epic B survives the C1 provider swap.
- Must-play and do-not-play lists exist once per event and every feature reads the same rows.
- Do-not-play matches are flagged in the DJ request queue.
- DJs save their own templates once and apply them to any event.

## Non-goals

- Live use on the night (a later version of B1).
- Matching against the DJ's local music library.
- Any guest-facing change.

## Anti-goals

- Songs stored as bare Spotify IDs. A swap to C1 would orphan them.
- A template edit that silently changes events that already applied it.

## Approaches

1. **Hybrid: rows for things queried or reordered, zod-checked jsonb for flexible parts (picked).** Run-of-show items and song-list entries are rows; question definitions, people lists and song snapshots are validated jsonb. Follows the trivia `questions` table and `events.branding` patterns already in the codebase, supports the later live mode (one item updated at a time) and A5's "up next" scene without a rewrite, and keeps question types open-ended.
2. **Fully normalized tables.** Strongest constraints, but every new question type or item field needs a migration, against the goal of expandable question types.
3. **One jsonb document per event.** Fastest to build, but DJ and couple edits overwrite each other, live mode wants per-item updates, and do-not-play matching would have to dig through JSON.

## Scope

### 1. `SongRef`

Domain type in `lib/domain/songRef.ts`, the only way Epic B stores a song.

- Fields: `title`, `artist`, `isrc` (nullable), `provider` (nullable string), `providerTrackId` (nullable), `albumArtUrl` (nullable).
- Two shapes: from search (built from a `Track`, all fields as returned) or free text (`title` and `artist` only, the rest null). DJs and couples type songs that aren't in the catalog.
- Zod schema with a parse that never throws: invalid content yields `null`, which the UI shows as "no song".
- `songRefFromTrack(track)` is the only conversion from `MusicCatalog` output.
- `Track.provider` stays the literal `'spotify'`. `SongRef.provider` is a plain string, so C1 adds a provider without touching stored rows.

### 2. Song matching

Pure function in `lib/domain/songMatch.ts`: `sameSong(a, b)`.

- Same ISRC when both have one, else same provider and track ID, else same normalized title and artist.
- Normalizing: lowercase, strip accents and punctuation, drop "feat./ft." credits and bracketed or dashed suffixes such as "(Remastered 2011)", "- Radio Edit", "(Live)".
- Vitest table of real-world pairs, both matches and near-misses.

Used by do-not-play flagging (below), B2's review and B3's de-duplication.

### 3. Event song lists

Migration `event_songs`:

- `id`, `event_id` (cascade), `list` (`must_play` | `do_not_play`, check constraint), `song` jsonb (SongRef), `isrc` text null (copied from `song` for indexing), `note` text null, `source` (`dj` | `client`, check constraint), `position` int, `created_at`.
- RLS: the owning DJ does everything; no anon access. B2's client writes go through B2's token functions.
- Unique index on `(event_id, list, isrc)` where `isrc` is not null, so the same recording isn't listed twice. Free-text duplicates are caught in the UI with `sameSong`.

DJ portal, Planning tab, "Songs" section: two lists, with add through the existing `/api/music/search` or free text, a note per song, remove and drag to reorder (`@dnd-kit`, already installed). Reordering uses one RPC in one statement, following `reorder_questions` (0012).

### 4. Do-not-play flag in the DJ queue

- The DJ request queue (`/dj/[eventId]/requests`, `QueueControl.tsx`; the Song Requests tab only links there) marks any pending request that `sameSong`-matches a do-not-play entry, with a "Do not play" badge and the entry's note.
- The queue refetches in the browser on Realtime events (`loadRankedRequests`), so the flag is computed in the browser: `QueueControl` loads the event's do-not-play rows (the DJ can read them under RLS) and runs the pure `sameSong` on every refetch, so requests that arrive live are flagged. The do-not-play rows reload on window focus; a Realtime subscription on `event_songs` isn't needed in v1.
- Nothing is stored and requests are not auto-rejected: the DJ decides.
- Requests are compared as SongRefs built from `song_requests` (`spotify_track_id`, `isrc`, `title`, `artist`). `lib/db/rankedRequests.ts` must widen its select to include `isrc`.

### 5. Account templates

Migration `planning_templates`:

- `id`, `dj_user_id` (cascade), `kind` (`run_of_show` | `questionnaire`, check constraint), `name`, `body` jsonb, `created_at`, `updated_at`.
- RLS: the owning DJ only.
- `body` is validated by the kind's zod schema, which B1 and B2 define. An invalid body is skipped in the list with a console error, never a crash.
- Built-in templates ("Standard wedding") live in code, not rows, so improvements ship to every DJ. The picker shows built-in first, then the DJ's own.
- Applying a template copies it into the event. Later template edits never change an event.
- DJ account page (`/dj/account`): a "Templates" section to rename and delete saved templates. Saving happens from the event (B1, B2).

### 6. Planning tab

- New DJ event tab "Planning", between Guests and Trivia, always visible (not tied to `enabled_apps`).
- Sections, in order: Run of show (B1), Questionnaire (B2), Songs (this foundation).
- Before B1 and B2 land, it holds only Songs.

### 7. `updated_at`

Epic B tables carry `updated_at`, kept by one shared trigger function in this migration. B1's "last updated" stamp and B2's change review read it.

## Testing

- Vitest: `SongRef` parsing (valid, free text, garbage), `sameSong` table, template body validation skipping bad rows.
- Playwright: add a do-not-play song, then a guest request for the same song shows the badge in the DJ queue.

## Done when

A DJ adds songs to both lists in the Planning tab, and a matching guest request shows "Do not play" in their queue.

## Calls made while writing (check these)

- Do-not-play flagging moved here from B2. It is useful without the questionnaire and only needs the lists.
- Matching never auto-rejects. It only flags.
- Flags are computed in the browser, because the queue refetches there. Do-not-play edits made mid-event show after the DJ refocuses the queue window.
- "Planning" is a new tab instead of a section inside Settings. Settings is already long, and planning is a separate job from configuring guest pages.
- Built-in templates live in code. A DJ who wants to change one saves a copy.

## Left to the builder

Normalization details beyond the listed rules, badge styling (design tokens only), and the exact RPC signatures.
