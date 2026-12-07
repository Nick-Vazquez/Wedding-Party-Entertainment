-- Shared updated_at trigger function (reused by later tables).
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Per-event must-play / do-not-play song lists.
create table event_songs (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  list text not null check (list in ('must_play', 'do_not_play')),
  song jsonb not null,
  isrc text,
  note text,
  source text not null default 'dj' check (source in ('dj', 'client')),
  position int not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index event_songs_event_list_isrc_key
  on event_songs (event_id, list, upper(isrc)) where isrc is not null;
create index event_songs_event_list_position_idx
  on event_songs (event_id, list, position);

create trigger event_songs_set_updated_at
  before update on event_songs
  for each row execute function public.set_updated_at();

alter table event_songs enable row level security;

create policy "dj manages own event songs" on event_songs
  for all to authenticated
  using (event_id in (select id from events where dj_user_id = (select auth.uid())))
  with check (event_id in (select id from events where dj_user_id = (select auth.uid())));

grant select, insert, update, delete on event_songs to authenticated;
grant all on event_songs to service_role;

-- One-statement reorder, security invoker so RLS still applies (see 0012).
create or replace function reorder_event_songs(p_event_id uuid, p_list text, p_ids uuid[])
returns void
language sql
set search_path = public
as $$
  update event_songs s
  set position = v.pos
  from (
    select t.id, (t.ord - 1)::int as pos
    from unnest(p_ids) with ordinality as t(id, ord)
  ) v
  where s.id = v.id and s.event_id = p_event_id and s.list = p_list;
$$;

grant execute on function reorder_event_songs(uuid, text, uuid[]) to authenticated;
