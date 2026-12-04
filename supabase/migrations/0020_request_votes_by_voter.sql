-- Votes count people (devices), not tables. Table votes can't be converted.
delete from request_votes;

-- Dropping table_id also drops its unique (request_id, table_id) constraint.
alter table request_votes
  drop column table_id,
  add column voter_id uuid not null,
  add constraint request_votes_request_id_voter_id_key unique (request_id, voter_id);
