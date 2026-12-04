alter table events
  add column branding jsonb not null default '{}'::jsonb
  constraint events_branding_is_object check (jsonb_typeof(branding) = 'object');
