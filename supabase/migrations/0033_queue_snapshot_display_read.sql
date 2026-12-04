-- Choosing Spotify as the big screen's now-playing source lets it read the snapshot,
-- independently of the requests display's spotify_queue_public toggle.
create policy "public reads queue snapshot for display" on spotify_queue_snapshot for select
  using (event_id in (select event_id from display_state where now_playing_source = 'spotify'));
