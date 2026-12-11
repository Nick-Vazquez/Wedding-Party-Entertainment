-- DJ early-access waitlist. Written only by the service role (server action
-- after captcha); approved_at is set by the owner in the dashboard and gates
-- account creation.
create table waitlist_signups (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  name text not null,
  events_per_year text check (events_per_year in ('1-10', '11-25', '26-50', '50+')),
  event_types text[] not null default '{}',
  dj_software text[] not null default '{}',
  captcha text not null check (captcha in ('v2', 'v3')),
  captcha_score real,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (email),
  check (email = lower(btrim(email)))
);

-- RLS on with no policies: anon/authenticated can never touch rows.
alter table waitlist_signups enable row level security;

-- Explicit, for projects that auto-grant on new public tables.
revoke all on waitlist_signups from anon, authenticated;
grant select, insert, update, delete on waitlist_signups to service_role;
