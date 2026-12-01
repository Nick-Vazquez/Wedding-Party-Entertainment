-- supabase/migrations/0004_table_finder.sql
create extension if not exists pg_trgm;

alter table tables add column floorplan_url text;

create table guests (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  name text not null,
  table_id uuid references tables(id) on delete set null
);

create index guests_name_trgm_idx on guests using gin (name gin_trgm_ops);

alter table guests enable row level security;

create policy "dj manages own guests" on guests for all
  using (event_id in (select id from events where dj_user_id = auth.uid()));

-- C-style (matching 0003's correct_choice_index fix): no public select policy
-- on the base table. Guest-facing reads go only through these two
-- security-definer functions, so an anon client can't dump the full guest
-- list/table assignments via PostgREST — only bounded search results or a
-- single already-known guest scoped to its own event.
create or replace function search_guests(p_event_id uuid, p_query text, p_threshold real, p_limit integer)
returns table (id uuid, name text, table_id uuid, table_label text, similarity real)
language sql stable security definer set search_path = public
as $$
  select g.id, g.name, g.table_id, t.label as table_label,
         similarity(g.name, p_query) as similarity
  from guests g
  left join tables t on t.id = g.table_id
  where g.event_id = p_event_id
    and similarity(g.name, p_query) > p_threshold
  order by similarity(g.name, p_query) desc
  limit p_limit;
$$;

create or replace function get_guest_by_id(p_guest_id uuid, p_event_id uuid)
returns table (id uuid, name text, table_id uuid)
language sql stable security definer set search_path = public
as $$
  select id, name, table_id
  from guests
  where id = p_guest_id and event_id = p_event_id;
$$;

grant execute on function search_guests(uuid, text, real, integer) to anon, authenticated;
grant execute on function get_guest_by_id(uuid, uuid) to anon, authenticated;

insert into storage.buckets (id, name, public)
values ('floorplans', 'floorplans', true)
on conflict (id) do nothing;

create policy "public reads floorplans" on storage.objects
  for select using (bucket_id = 'floorplans');

create policy "authenticated uploads floorplans" on storage.objects
  for insert to authenticated with check (bucket_id = 'floorplans');

create policy "authenticated replaces floorplans" on storage.objects
  for update to authenticated using (bucket_id = 'floorplans');
