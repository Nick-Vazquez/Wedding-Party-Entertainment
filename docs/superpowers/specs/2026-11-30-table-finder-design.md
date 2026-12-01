# Table Finder App — Design Spec

## Context

Part of the same "day-of wedding" platform as the DJ trivia app
(`2026-11-30-dj-trivia-app-design.md`): several purpose-built sub-apps per
event. This spec covers the **guest table-finder** sub-app: guests look up
their seating assignment and a map to find it, without staff intervention.

## Purpose & success criteria

- A planner/DJ enters the guest list and table assignments ahead of the
  event, and uploads a floorplan image per table.
- A guest opens a link on their phone, finds their table by typing their
  name (typos/nicknames tolerated), and sees a map image for that table.
- Success = a guest who already searched once on their phone that night
  gets their table instantly on return, no retyping, with a visible option
  to search a different name (lost phone, helping another guest, etc).

## Scope (v1)

In scope:
- New authenticated management view (extends existing planner/DJ auth from
  the trivia app): add/edit/remove guests, assign each guest to a table,
  upload one static floorplan image per table.
- Guest-facing route, no auth: `/find/[eventCode]` — name search box, fuzzy
  matched results, select result to see table + floorplan image.
- Returning-guest fast path: once a guest selects a match, remember that
  guest for the rest of the night on that device; reopening the page shows
  their table directly, with a visible "not you? search another name" link.
- Fuzzy name search (Postgres `pg_trgm` trigram similarity) — tolerates
  typos and partial names ("Jon" matching "Jonathan").
- Multi-event from day one, same `events` table/scoping pattern as trivia.

Out of scope (deferred):
- Interactive/zoomable venue maps — v1 map is a single static image per
  table, uploaded by the planner.
- Guest accounts or cross-device identity — the fast path is local to one
  device/browser for one night.
- Bulk guest import (CSV upload) — guests are entered one at a time via the
  management UI in v1.
- Search beyond name (no table-number lookup, no QR codes).
- Any seating-change notifications — if a planner moves a guest after
  they've already loaded their result, the guest must search again to see
  the update (no push/realtime needed here, unlike the trivia app).

## Stack

- Next.js (App Router), same repo/conventions as the trivia app.
- Supabase Postgres for data; `pg_trgm` extension for fuzzy search. No
  Realtime needed (no live sync requirement in this sub-app).
- Supabase Storage for floorplan images (one image per table).

## Data model

- Reuses `events` from the trivia app verbatim: same `event_id` scoping,
  same single-owner (`dj_user_id`) auth model — no separate planner role
  in v1, and the existing `join_code` is reused as `[eventCode]` for this
  app too (one code per event across all sub-apps, not a second code
  space).
- `tables` is the same row set the trivia app writes (one shared table
  list per event, not a per-app copy) — add `floorplan_url` column
  (Supabase Storage public URL, non-guessable UUID-keyed object path).
  Public bucket is fine: a floorplan image carries no guest data, so no
  signed-URL/auth flow needed to serve it.
- `guests` (id, event_id, name, table_id) — new table.

Migration adds `pg_trgm` extension and a GIN trigram index on
`guests.name`:

```sql
create extension if not exists pg_trgm;
create index guests_name_trgm_idx on guests using gin (name gin_trgm_ops);
```

## Search flow

1. Guest types into search box (debounced, e.g. 250ms).
2. Server action/query:
   ```sql
   select id, name, table_id
   from guests
   where event_id = $1
     and similarity(name, $2) > 0.3
   order by similarity(name, $2) desc
   limit 5;
   ```
3. Guest picks their match from the ranked list (even a single strong match
   still shows as a pick, not an auto-redirect — avoids silently resolving
   to the wrong "Jon").
4. On pick: write `{ eventCode, guestId, guestName }` to `localStorage`,
   render table number + floorplan image.
5. On return visit: if `localStorage` has an entry for this `eventCode`,
   skip straight to the table/map view for that `guestId`, with a
   "search another name" link that clears the stored match and re-shows
   the search box.

## Edge cases

- No match above the similarity threshold: show "no match, try again" —
  never show zero-confidence results.
- Guest picks a match, then the planner reassigns their table afterward:
  guest's cached view is stale until they search again; acceptable per
  scope (no realtime in v1).
- Two guests with identical names at the same event: both appear as
  separate ranked results; guest must pick the correct one (table shown in
  the result row to disambiguate, e.g. "Jon Smith — Table 4").
- Planner deletes a guest who already has a cached match on some device:
  that device's cached `guestId` fetch returns not-found on return visit;
  falls back to showing the search box.
- Floorplan not yet uploaded for a table: show table name/number with a
  "map coming soon" placeholder instead of a broken image.

## Testing

- Core logic to unit test: similarity-query construction/thresholding
  (pure function from input to SQL params), localStorage fast-path
  resolution logic (cached guest found / stale / absent).
- Fuzzy search ranking quality (real typo/nickname cases) verified
  manually against seeded guest-list data; not worth a scored precision
  test suite at this scale.

## Approaches considered

- **Name matching:** exact/prefix match (simple, zero false positives, but
  breaks on typos/nicknames) vs. fuzzy trigram match via `pg_trgm` (tolerant
  of typos, same DB, no new service). Chose fuzzy — guests will mistype
  names live at a wedding, and the planner explicitly wanted to use this
  pattern.
- **Returning-guest identity:** per-guest invite link/token (works across
  devices, requires generating/distributing tokens per guest) vs. device
  localStorage (zero distribution cost, single-device only). Chose
  localStorage — guests only need to be remembered on the one phone they
  searched from for one night.
