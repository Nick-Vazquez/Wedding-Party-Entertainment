-- supabase/migrations/0005_song_requests.sql
alter table events add column spotify_queue_public boolean not null default false;

create table dj_spotify_tokens (
  dj_user_id uuid primary key references auth.users(id),
  access_token text not null,
  refresh_token text not null,
  expires_at timestamptz not null
);

create table song_requests (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  spotify_track_id text not null,
  title text not null,
  artist text not null,
  album_art_url text,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'played')),
  requested_at timestamptz not null default now()
);
create unique index song_requests_pending_track_idx on song_requests (event_id, spotify_track_id) where status = 'pending';

create table request_votes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references song_requests(id) on delete cascade,
  table_id uuid not null references tables(id) on delete cascade,
  voted_at timestamptz not null default now(),
  unique (request_id, table_id)
);

create table spotify_queue_snapshot (
  event_id uuid primary key references events(id) on delete cascade,
  now_playing jsonb,
  queue jsonb not null default '[]'::jsonb,
  fetched_at timestamptz not null default now()
);

alter table dj_spotify_tokens enable row level security;
alter table song_requests enable row level security;
alter table request_votes enable row level security;
alter table spotify_queue_snapshot enable row level security;

create policy "dj manages own token" on dj_spotify_tokens for all using (auth.uid() = dj_user_id);

create policy "public reads requests" on song_requests for select using (true);
create policy "public inserts requests" on song_requests for insert with check (true);
create policy "dj updates own event requests" on song_requests for update
  using (event_id in (select id from events where dj_user_id = auth.uid()));

create policy "public reads votes" on request_votes for select using (true);
create policy "public inserts votes" on request_votes for insert with check (true);

create policy "public reads queue snapshot" on spotify_queue_snapshot for select using (true);
create policy "dj writes own queue snapshot" on spotify_queue_snapshot for all
  using (event_id in (select id from events where dj_user_id = auth.uid()));
