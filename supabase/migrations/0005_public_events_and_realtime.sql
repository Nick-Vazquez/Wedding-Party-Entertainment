-- supabase/migrations/0005_public_events_and_realtime.sql
create policy "public reads events" on events for select using (true);

alter publication supabase_realtime add table events, song_requests, request_votes, spotify_queue_snapshot;
