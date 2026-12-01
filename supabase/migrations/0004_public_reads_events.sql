-- supabase/migrations/0004_public_reads_events.sql

-- Ship-blocking: `events` had no public SELECT RLS policy, only
-- "dj manages own events" (auth.uid() = dj_user_id). getEventByJoinCode
-- (lib/db/eventsByJoinCode.ts) runs as the anonymous Supabase client, so with
-- no public-read policy it matched zero rows for every guest on every join
-- code — /play/[sessionCode] and /display/[sessionCode] always rendered
-- "Session not found," regardless of the code's validity.
--
-- This mirrors the existing public-read policies already present on
-- `tables`, `questions`/`questions_public`, `sessions`, and `answers`.
-- Postgres RLS is permissive-OR across policies for the same command, so
-- this coexists with "dj manages own events" without weakening it.
create policy "public reads events" on events for select using (true);
