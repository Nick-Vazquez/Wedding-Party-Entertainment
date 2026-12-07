-- B1: run of show items per event, plus owner-only per-event planning fields (events is publicly readable).
create table run_of_show_items (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  position int not null,
  title text not null check (char_length(title) between 1 and 120),
  moment_key text check (moment_key ~ '^[a-z0-9_]{1,60}$'),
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

-- Delete-all-and-insert in one transaction. Items are snake_case jsonb in array order;
-- positions are assigned from the array index.
create or replace function replace_run_of_show(p_event_id uuid, p_items jsonb)
returns void
language plpgsql
set search_path = public
as $$
begin
  delete from run_of_show_items where event_id = p_event_id;
  insert into run_of_show_items (
    event_id, position, title, moment_key, planned_minutes, duration_minutes, pinned,
    song, song_note, people, script, cue, vendors, vendor_notes, dj_notes
  )
  select
    p_event_id, (t.ord - 1)::int, v.title, v.moment_key, v.planned_minutes, v.duration_minutes,
    coalesce(v.pinned, false), v.song, v.song_note, coalesce(v.people, '[]'::jsonb), v.script, v.cue,
    coalesce(array(select jsonb_array_elements_text(v.vendors)), '{}'), v.vendor_notes, v.dj_notes
  from jsonb_array_elements(p_items) with ordinality as t(item, ord),
    jsonb_to_record(t.item) as v(
      title text, moment_key text, planned_minutes int, duration_minutes int, pinned boolean,
      song jsonb, song_note text, people jsonb, script text, cue text, vendors jsonb,
      vendor_notes text, dj_notes text
    );
end;
$$;

-- Inserts one item after p_after_position (-1 inserts first; null appends), shifting later
-- positions up by one. The append position is computed here so concurrent appends can't
-- collide. The deferred unique constraint tolerates the transient collisions.
create or replace function insert_run_of_show_item(p_event_id uuid, p_after_position int, p_item jsonb)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_pos int;
  v_id uuid;
begin
  v_pos := coalesce(
    p_after_position + 1,
    (select coalesce(max(position) + 1, 0) from run_of_show_items where event_id = p_event_id)
  );
  update run_of_show_items set position = position + 1
  where event_id = p_event_id and position >= v_pos;

  insert into run_of_show_items (
    event_id, position, title, moment_key, planned_minutes, duration_minutes, pinned,
    song, song_note, people, script, cue, vendors, vendor_notes, dj_notes
  )
  select
    p_event_id, v_pos, v.title, v.moment_key, v.planned_minutes, v.duration_minutes,
    coalesce(v.pinned, false), v.song, v.song_note, coalesce(v.people, '[]'::jsonb), v.script, v.cue,
    coalesce(array(select jsonb_array_elements_text(v.vendors)), '{}'), v.vendor_notes, v.dj_notes
  from jsonb_to_record(p_item) as v(
    title text, moment_key text, planned_minutes int, duration_minutes int, pinned boolean,
    song jsonb, song_note text, people jsonb, script text, cue text, vendors jsonb,
    vendor_notes text, dj_notes text
  )
  returning id into v_id;
  return v_id;
end;
$$;

-- Sets planned_minutes for several items in one statement.
create or replace function apply_run_of_show_shift(p_event_id uuid, p_changes jsonb)
returns void
language sql
set search_path = public
as $$
  update run_of_show_items i
  set planned_minutes = c.planned_minutes
  from jsonb_to_recordset(p_changes) as c(id uuid, planned_minutes int)
  where i.id = c.id and i.event_id = p_event_id;
$$;

-- Couple names, venue and vendor contacts: owner-only, so they live outside the public events table.
create table event_planning (
  event_id uuid primary key references events(id) on delete cascade,
  planning jsonb not null default '{}' check (jsonb_typeof(planning) = 'object'),
  updated_at timestamptz not null default now()
);

create trigger event_planning_set_updated_at
  before update on event_planning
  for each row execute function public.set_updated_at();

alter table event_planning enable row level security;

create policy "dj manages own event planning" on event_planning
  for all to authenticated
  using (event_id in (select id from events where dj_user_id = (select auth.uid())))
  with check (event_id in (select id from events where dj_user_id = (select auth.uid())));

grant select, insert, update, delete on event_planning to authenticated;
grant all on event_planning to service_role;

-- Atomic top-level merge of a planning patch (last writer wins per key); security invoker so RLS applies.
create or replace function merge_event_planning(p_event_id uuid, p_patch jsonb)
returns jsonb
language sql
set search_path = public
as $$
  insert into event_planning (event_id, planning, updated_at)
  values (p_event_id, p_patch, now())
  on conflict (event_id) do update
    set planning = event_planning.planning || excluded.planning, updated_at = now()
  returning planning;
$$;

-- Bumps the "last updated" stamp (deleting an item leaves no row to carry a newer updated_at).
create or replace function touch_event_planning(p_event_id uuid)
returns void
language sql
set search_path = public
as $$
  insert into event_planning (event_id) values (p_event_id)
  on conflict (event_id) do update set updated_at = now();
$$;

revoke execute on function apply_run_of_show_shift(uuid, jsonb) from public, anon;
grant execute on function apply_run_of_show_shift(uuid, jsonb) to authenticated;
revoke execute on function reorder_run_of_show(uuid, uuid[]) from public, anon;
grant execute on function reorder_run_of_show(uuid, uuid[]) to authenticated;
revoke execute on function replace_run_of_show(uuid, jsonb) from public, anon;
grant execute on function replace_run_of_show(uuid, jsonb) to authenticated;
revoke execute on function insert_run_of_show_item(uuid, int, jsonb) from public, anon;
grant execute on function insert_run_of_show_item(uuid, int, jsonb) to authenticated;
revoke execute on function merge_event_planning(uuid, jsonb) from public, anon;
grant execute on function merge_event_planning(uuid, jsonb) to authenticated;
revoke execute on function touch_event_planning(uuid) from public, anon;
grant execute on function touch_event_planning(uuid) to authenticated;
