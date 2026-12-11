-- Accepted pre-event requests are exported to the DJ's playlist, so a public
-- insert must not arrive already approved. Only the DJ changes status.
drop policy if exists "public inserts requests" on song_requests;
create policy "public inserts requests" on song_requests for insert with check (status = 'pending');
