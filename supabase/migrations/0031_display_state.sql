-- What the big screen should show (A5). No row means "rotate with the event's defaults".
-- `rotation` is reserved for a live override; the defaults live in events.branding.
create table display_state (
  event_id uuid primary key references events(id) on delete cascade,
  scene text check (scene in ('welcome', 'now_playing', 'standings')),
  rotation jsonb,
  announcement text,
  announcement_until timestamptz,
  now_playing jsonb,
  now_playing_source text not null default 'manual' check (now_playing_source in ('manual', 'spotify')),
  updated_at timestamptz not null default now()
);

alter table display_state enable row level security;

create policy "public reads display state" on display_state for select using (true);

create policy "dj inserts own display state" on display_state
  for insert to authenticated
  with check (event_id in (select id from events where dj_user_id = (select auth.uid())));

create policy "dj updates own display state" on display_state
  for update to authenticated
  using (event_id in (select id from events where dj_user_id = (select auth.uid())))
  with check (event_id in (select id from events where dj_user_id = (select auth.uid())));

create policy "dj deletes own display state" on display_state
  for delete to authenticated
  using (event_id in (select id from events where dj_user_id = (select auth.uid())));

-- Explicit, for projects that don't auto-grant on new public tables.
grant select on display_state to anon;
grant select, insert, update, delete on display_state to authenticated;
grant all on display_state to service_role;

alter publication supabase_realtime add table display_state;
