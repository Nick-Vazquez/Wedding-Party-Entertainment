-- supabase/migrations/0007_realtime_song_request_tables.sql
-- The public-read policy on `events` is already added by
-- 0004_public_reads_events.sql. This migration only extends the
-- supabase_realtime publication to cover `events` (needed for the
-- song-request display page's live spotify_queue_public toggle) plus
-- this feature's own new tables, none of which were in the publication
-- added by 0002_enable_realtime.sql.
alter publication supabase_realtime add table events, song_requests, request_votes, spotify_queue_snapshot;
