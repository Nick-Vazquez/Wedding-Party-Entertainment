-- supabase/migrations/0009_scope_queue_snapshot_visibility.sql
-- The queue mirror was gated client-side only: any anon client could read
-- spotify_queue_snapshot directly even with the DJ's sharing toggle off. Scope
-- the public select policy to the owning event's spotify_queue_public flag so the
-- toggle is enforced by RLS.
drop policy "public reads queue snapshot" on spotify_queue_snapshot;

create policy "public reads queue snapshot when public" on spotify_queue_snapshot for select
  using (event_id in (select id from events where spotify_queue_public));
