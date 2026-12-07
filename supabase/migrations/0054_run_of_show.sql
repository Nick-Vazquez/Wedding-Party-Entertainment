-- B1: run of show items per event, plus per-event planning fields.
create table run_of_show_items (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  position int not null,
  title text not null check (char_length(title) between 1 and 120),
  moment_key text,
  planned_minutes int check (planned_minutes between 0 and 2879),
  duration_minutes int check (duration_minutes >= 0),
  pinned boolean not null default false,
  song jsonb,
  song_note text check (char_length(song_note) <= 200),
  people jsonb not null default '[]',
  script text check (char_length(script) <= 4000),
  cue text check (char_length(cue) <= 200),
  vendors text[] not null default '{}',
  vendor_notes text check (char_length(vendor_notes) <= 2000),
  dj_notes text check (char_length(dj_notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Deferred so a single-statement reorder can pass through collisions (see 0012).
  constraint run_of_show_items_event_position_key
    unique (event_id, position) deferrable initially deferred
);

create unique index run_of_show_items_event_moment_key
  on run_of_show_items (event_id, moment_key) where moment_key is not null;

create trigger run_of_show_items_set_updated_at
  before update on run_of_show_items
  for each row execute function public.set_updated_at();

alter table run_of_show_items enable row level security;

create policy "dj manages own run of show" on run_of_show_items
  for all to authenticated
  using (event_id in (select id from events where dj_user_id = (select auth.uid())))
  with check (event_id in (select id from events where dj_user_id = (select auth.uid())));

grant select, insert, update, delete on run_of_show_items to authenticated;
grant all on run_of_show_items to service_role;

-- One-statement reorder, security invoker so RLS still applies (see 0012).
create or replace function reorder_run_of_show(p_event_id uuid, p_ids uuid[])
returns void
language sql
set search_path = public
as $$
  update run_of_show_items i
  set position = v.pos
  from (
    select t.id, (t.ord - 1)::int as pos
    from unnest(p_ids) with ordinality as t(id, ord)
  ) v
  where i.id = v.id and i.event_id = p_event_id;
$$;

grant execute on function reorder_run_of_show(uuid, uuid[]) to authenticated;

alter table events
  add column planning jsonb not null default '{}'
  check (jsonb_typeof(planning) = 'object');
