alter table song_requests
  add column requester_guest_id uuid references guests(id) on delete set null,
  add column requester_name text;

create index song_requests_requester_guest_id_idx on song_requests (requester_guest_id);

-- Guests have no update policy on song_requests. This is the one write they get:
-- naming a pending request that is still anonymous.
create function claim_song_request(p_request_id uuid, p_guest_id uuid, p_name text)
returns void
language sql security definer set search_path = public
as $$
  update song_requests r
  set requester_name = p_name,
      requester_guest_id = (select g.id from guests g where g.id = p_guest_id and g.event_id = r.event_id)
  where r.id = p_request_id
    and r.status = 'pending'
    and r.requester_name is null
    and btrim(p_name) <> '';
$$;

grant execute on function claim_song_request(uuid, uuid, text) to anon, authenticated;
