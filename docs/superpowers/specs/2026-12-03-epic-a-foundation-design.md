# Epic A foundation (Phase 0)

Source: [Guest Experience & Branding Backlog](https://claude.ai/artifact/EHvSFwJhDBmj9ZcQoWMpS9), Epic A.

## Intent

Epic A is an MVP to show product viability to a DJ being hired for an event, and to collect their feedback. It is a personal project with no deadline, built by one Claude-assisted engineer. All of A1–A9 stays in scope, each as small as possible.

This foundation covers only what at least two Epic A items share, so they don't each rework it.

## Scope

### 1. EventConfig

- Domain type `EventConfig` in `lib/domain`, plus a pure function that builds it from an event row. Fallbacks live only there.
- `getEventByJoinCode` returns `EventConfig`, keeping its current fields and adding `subtitle`, `startsAt`, `timezone` and `branding`.
- Guest pages keep calling `getEventByJoinCode`. They never read raw columns.
- No account-level merge yet. A2 adds it.

### 2. `events.branding`

- Migration: `branding jsonb not null default '{}'`, constrained to a JSON object.
- Zod schema (new dependency: `zod`) shared by the setup pane and guest pages. It starts with no fields; each later item adds its own.
- Parsing never throws. Invalid or unknown content falls back to defaults.

### 3. Event start time

- Migration: add `starts_at timestamptz` and `timezone text` (IANA name), then drop `event_date`.
- Both are nullable, with a check constraint that they are set or null together.
- Setup pane "Event details": date, start time and timezone. The timezone defaults to the browser's.
- Local date and time are converted to and from `starts_at` by a pure domain function, tested across a DST change.
- The server rejects an unknown timezone.
- Update every current `eventDate` user (settings page, `lib/db/events.ts`, QR code route test).

### 4. MusicCatalog

- Domain interface: `search(query): Promise<Track[]>`.
- `Track`: `provider`, `providerTrackId`, `title`, `artist`, `albumArtUrl`, `isrc` (nullable).
- A Spotify implementation wraps `lib/spotify`. The search route and requests UI use only `Track`. The route path becomes `/api/music/search`.
- Migration: `song_requests.isrc text null`, saved on new requests.
- `spotify_track_id` stays as it is. C1 does the column swap.
- Spotify queue and now-playing code is out of scope (C2).

## Not in this spec

- Account-level defaults (A2), setup pane reorganisation, moving guest colors to design tokens, `getTrack`.
- Security and privacy fixes. These get a dedicated pass after the MVP. Validation lives in API routes, assuming clients go through them.

## Approaches

1. **Thin foundation (picked).** Only shared groundwork. About 1–2 days, little visible change.
2. **No foundation, grow per item.** Earlier visible progress, but the resolver gets reworked and items can't run in parallel.
3. **Full Phase 0.** Adds account defaults, pane sections and design tokens. Builds structure before anything uses it.

## Testing

- Vitest: config building, branding parsing, time conversion, Spotify-to-`Track` mapping.
- Existing Playwright flows still pass.

## Calls made while writing (check these)

- Existing `event_date` values are backfilled as 12:00 with timezone `UTC`, to be corrected by hand.
- `getTrack` is left to C1 because nothing calls it yet.
- Design tokens are left out, although the backlog suggests doing them now.

## Left to the builder

File names, migration split and form layout. Read `node_modules/next/dist/docs` before touching routes or caching.
