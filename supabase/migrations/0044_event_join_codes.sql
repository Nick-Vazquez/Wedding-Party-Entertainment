-- Vanity join codes (A9). Every code an event has had; events.join_code stays the current one.
create table event_join_codes (
  code text primary key check (code = upper(code)),
  event_id uuid not null references events(id) on delete cascade,
  is_current boolean not null,
  created_at timestamptz not null default clock_timestamp()
);

create index event_join_codes_event_id_idx on event_join_codes (event_id);
create unique index event_join_codes_one_current_idx on event_join_codes (event_id) where is_current;

insert into event_join_codes (code, event_id, is_current)
select join_code, id, true from events;

alter table event_join_codes enable row level security;

create policy "public reads event join codes" on event_join_codes for select using (true);

-- Written only by the trigger below, so a code can't be released or taken over through the API.
grant select on event_join_codes to anon, authenticated;
grant all on event_join_codes to service_role;

create function record_event_join_code()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.event_join_codes set is_current = false where event_id = new.id and is_current;
  update public.event_join_codes set is_current = true where event_id = new.id and code = new.join_code;
  if found then
    return null;
  end if;

  -- The events row is locked by this update, so concurrent changes can't both pass the count.
  if tg_op = 'UPDATE' then
    if new.join_code !~ '^[A-Z0-9]{4,12}$' then
      raise check_violation using message = 'JOIN_CODE_INVALID';
    end if;
    if (select count(*) from public.event_join_codes where event_id = new.id) >= 5 then
      raise check_violation using message = 'JOIN_CODE_LIMIT';
    end if;
  end if;

  -- A code another event has ever held fails here on the primary key.
  insert into public.event_join_codes (code, event_id, is_current) values (new.join_code, new.id, true);
  return null;
end;
$$;

revoke execute on function record_event_join_code() from public, anon, authenticated;

create trigger events_record_join_code
  after insert or update of join_code on events
  for each row execute function record_event_join_code();
