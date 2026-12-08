-- DJ-level planning templates (run of show, questionnaire). Bodies are
-- validated in code by each kind's zod schema.
create table planning_templates (
  id uuid primary key default gen_random_uuid(),
  dj_user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('run_of_show', 'questionnaire')),
  name text not null check (char_length(name) between 1 and 80),
  body jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index planning_templates_dj_kind_idx on planning_templates (dj_user_id, kind, created_at);

create trigger planning_templates_set_updated_at
  before update on planning_templates
  for each row execute function public.set_updated_at();

alter table planning_templates enable row level security;

create policy "dj manages own templates" on planning_templates
  for all to authenticated
  using (dj_user_id = (select auth.uid()))
  with check (dj_user_id = (select auth.uid()));

grant select, insert, update, delete on planning_templates to authenticated;
grant all on planning_templates to service_role;
