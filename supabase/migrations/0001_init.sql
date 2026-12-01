-- supabase/migrations/0001_init.sql
create table events (
  id uuid primary key default gen_random_uuid(),
  dj_user_id uuid not null references auth.users(id),
  name text not null,
  join_code text not null unique,
  created_at timestamptz not null default now()
);

create table tables (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  label text not null
);

create table questions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  "order" integer not null,
  text text not null,
  choices jsonb not null,
  correct_choice_index integer not null,
  unique (event_id, "order")
);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'running', 'revealed', 'finished')),
  current_question_id uuid references questions(id),
  created_at timestamptz not null default now()
);

create table answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  question_id uuid not null references questions(id) on delete cascade,
  table_id uuid not null references tables(id) on delete cascade,
  choice_index integer not null,
  answered_at timestamptz not null default now(),
  unique (session_id, question_id, table_id)
);

alter table events enable row level security;
alter table tables enable row level security;
alter table questions enable row level security;
alter table sessions enable row level security;
alter table answers enable row level security;

create policy "dj manages own events" on events
  for all using (auth.uid() = dj_user_id);

create policy "public reads tables" on tables for select using (true);
create policy "dj manages own tables" on tables for all
  using (event_id in (select id from events where dj_user_id = auth.uid()));

create policy "public reads questions" on questions for select using (true);
create policy "dj manages own questions" on questions for all
  using (event_id in (select id from events where dj_user_id = auth.uid()));

create policy "public reads sessions" on sessions for select using (true);
create policy "dj manages own sessions" on sessions for all
  using (event_id in (select id from events where dj_user_id = auth.uid()));

create policy "public reads answers" on answers for select using (true);
create policy "public inserts answers" on answers for insert with check (true);
create policy "public updates own table answers" on answers for update using (true);
