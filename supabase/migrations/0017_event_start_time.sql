alter table events add column starts_at timestamptz;
alter table events add column timezone text;

-- Existing dates had no time or zone: assume noon UTC, to be corrected by hand.
update events
  set starts_at = (event_date + time '12:00') at time zone 'UTC', timezone = 'UTC'
  where event_date is not null;

alter table events
  add constraint events_start_time_complete check ((starts_at is null) = (timezone is null));

alter table events drop column event_date;
