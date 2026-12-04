-- Hosted projects don't auto-expose new tables to the Data API roles, so the
-- table privileges the earlier migrations relied on have to be explicit.
-- RLS still decides which rows each role can touch.
-- dj_profiles and display_state already grant their own.

grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on
  events, tables, questions, sessions, guests,
  dj_spotify_tokens, song_requests, request_votes, spotify_queue_snapshot
to authenticated, service_role;

-- anon gets only what has a public policy. guests is reached through the
-- security definer RPCs; dj_spotify_tokens is DJ-only.
grant select on
  events, tables, questions, sessions,
  song_requests, request_votes, spotify_queue_snapshot
to anon;
grant insert on song_requests, request_votes to anon;

-- Votes are written only through cast_answer_vote().
grant select on answer_votes to anon, authenticated;
grant all on answer_votes to service_role;

-- questions_public runs with its owner's rights (bypasses RLS) and is
-- auto-updatable, so it must stay read-only. Older stacks auto-granted writes.
revoke insert, update, delete, truncate on questions_public from anon, authenticated;
grant select on questions_public to anon, authenticated, service_role;
