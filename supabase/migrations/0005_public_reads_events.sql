-- supabase/migrations/0005_public_reads_events.sql

-- `events` (0001_init.sql) only had "dj manages own events" (auth.uid() =
-- dj_user_id), with no public SELECT policy at all. That blocks every
-- anon guest-facing lookup by join code — getEventByJoinCode
-- (lib/db/eventsByJoinCode.ts) runs as the anon role for unauthenticated
-- guests, so under RLS it could never see any event row. This affected
-- the trivia app's existing /play and /display routes as well as the new
-- table-finder /find and /api/guests/* routes — not something either
-- feature introduced, a pre-existing gap in the base schema.
--
-- Matches the existing "public reads <table>" pattern already used for
-- tables/questions/sessions/answers (0001_init.sql). Accepted trade-off:
-- like those tables, this allows an anon client to list every event row
-- (including every join_code) directly via the REST API, not just the
-- one being looked up by code — consistent with this schema's existing
-- anon-read posture elsewhere, not a new exception.
create policy "public reads events" on events for select using (true);
