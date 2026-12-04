-- Private recap (A7). Never on `events`, which the public can read. The password is
-- stored readable because the DJ portal shows it.
create table event_recap_access (
  event_id uuid primary key references events(id) on delete cascade,
  slug text not null unique,
  password text not null check (char_length(password) between 4 and 64)
);

alter table event_recap_access enable row level security;

create policy "dj manages own recap access" on event_recap_access
  for all to authenticated
  using (event_id in (select id from events where dj_user_id = (select auth.uid())))
  with check (event_id in (select id from events where dj_user_id = (select auth.uid())));

grant select, insert, update, delete on event_recap_access to authenticated;
grant all on event_recap_access to service_role;

-- Guests reach the table only through these. Attempts are not limited (security pass).
create function find_recap_event(p_slug text)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select event_id from public.event_recap_access where slug = p_slug;
$$;

-- The pass a device keeps; null for a wrong password. Changing the password voids old passes.
create function unlock_recap(p_slug text, p_password text)
returns text
language sql stable security definer set search_path = ''
as $$
  select encode(sha256(convert_to(slug || ':' || password, 'UTF8')), 'hex')
  from public.event_recap_access
  where slug = p_slug and password = p_password;
$$;

create function check_recap_pass(p_slug text, p_pass text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.event_recap_access
    where slug = p_slug and encode(sha256(convert_to(slug || ':' || password, 'UTF8')), 'hex') = p_pass
  );
$$;

revoke execute on function find_recap_event(text), unlock_recap(text, text), check_recap_pass(text, text) from public;
grant execute on function find_recap_event(text), unlock_recap(text, text), check_recap_pass(text, text)
  to anon, authenticated, service_role;
