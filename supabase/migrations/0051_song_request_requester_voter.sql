-- The device that asked for a song (A8). Covered by the table's existing grants.
alter table song_requests add column requester_voter_id uuid;

-- The claim also records the device, unless one is already stored: only the first
-- requester counts. The default keeps three-argument callers working during a deploy.
drop function claim_song_request(uuid, uuid, text);

create function claim_song_request(p_request_id uuid, p_guest_id uuid, p_name text, p_voter_id uuid default null)
returns void
language sql security definer set search_path = public
as $$
  update song_requests r
  set requester_name = p_name,
      requester_guest_id = (select g.id from guests g where g.id = p_guest_id and g.event_id = r.event_id),
      requester_voter_id = coalesce(r.requester_voter_id, p_voter_id)
  where r.id = p_request_id
    and r.status = 'pending'
    and r.requester_name is null
    and btrim(p_name) <> '';
$$;

revoke execute on function claim_song_request(uuid, uuid, text, uuid) from public;
grant execute on function claim_song_request(uuid, uuid, text, uuid) to anon, authenticated, service_role;
