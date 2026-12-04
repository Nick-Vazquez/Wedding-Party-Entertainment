# Epic A foundation: plan

Spec: `docs/superpowers/specs/2026-12-03-epic-a-foundation-design.md`

1. Domain (test first): `branding.ts` (zod, never throws), `eventConfig.ts` (`EventConfig`,
   `buildEventConfig`; `AppKey` moves here), `eventTime.ts` (wall time <-> UTC, zone validation),
   `musicCatalog.ts` (`Track`, `MusicCatalog`, `isTrack`).
2. Migrations: `0016_event_branding`, `0017_event_start_time` (backfill 12:00 UTC, drop
   `event_date`), `0018_song_request_isrc`.
3. Data: `getEventByJoinCode` returns `EventConfig`; `lib/db/events` uses `startsAt`/`timezone`.
4. Setup pane: date, start time, timezone (browser default); server action validates via domain.
5. Music: `lib/spotify/catalog.ts` implements `MusicCatalog`; `/api/music/search`;
   requests UI and `/api/requests` use `Track`; save `isrc`.
6. Verify: Vitest, lint (no new problems), build, e2e against a throwaway local Supabase
   (separate `project_id` and ports, so the shared local DB is not migrated).

DST rule: a skipped local time shifts forward; a repeated one takes the earlier instant.

Deploy note: 0017 drops a column, so apply migrations and deploy code together.
