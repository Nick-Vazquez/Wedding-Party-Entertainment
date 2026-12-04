-- Marks requests made before the event (A6). Covered by the table's existing grants.
alter table song_requests add column pre_event boolean not null default false;
