-- Table majority answers: one vote per phone per question replaces the single,
-- last-tap-wins row per table. Old answers are dropped, not converted.
create table answer_votes (
  session_id uuid not null references sessions(id) on delete cascade,
  question_id uuid not null references questions(id) on delete cascade,
  table_id uuid not null references tables(id) on delete cascade,
  voter_id uuid not null,
  choice_index integer not null check (choice_index >= 0),
  updated_at timestamptz not null default now(),
  primary key (session_id, question_id, voter_id)
);

create index answer_votes_question_id_idx on answer_votes (question_id);
create index answer_votes_table_id_idx on answer_votes (table_id);

alter table answer_votes enable row level security;
create policy "public reads answer votes" on answer_votes for select using (true);

-- No insert or update policy: this function is the only way to write a vote, so
-- the "current and unrevealed" rule can't be skipped through PostgREST.
-- Returns false when the vote is rejected.
create function cast_answer_vote(
  p_session_id uuid,
  p_question_id uuid,
  p_table_id uuid,
  p_voter_id uuid,
  p_choice_index integer
)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  v_event_id uuid;
begin
  -- The lock makes a concurrent reveal wait, so no vote lands after it.
  select event_id into v_event_id from sessions
  where id = p_session_id and status = 'running' and current_question_id = p_question_id
  for share;

  if not found
    or not exists (select 1 from tables where id = p_table_id and event_id = v_event_id)
    or not exists (
      select 1 from questions
      where id = p_question_id and event_id = v_event_id
        and p_choice_index >= 0 and p_choice_index < jsonb_array_length(choices)
    )
  then
    return false;
  end if;

  insert into answer_votes as v (session_id, question_id, table_id, voter_id, choice_index, updated_at)
  values (p_session_id, p_question_id, p_table_id, p_voter_id, p_choice_index, clock_timestamp())
  on conflict (session_id, question_id, voter_id) do update
    set table_id = excluded.table_id, choice_index = excluded.choice_index, updated_at = excluded.updated_at
    -- A re-tap must not cost the choice its place in a tie.
    where (v.table_id, v.choice_index) is distinct from (excluded.table_id, excluded.choice_index);

  return true;
end;
$$;

revoke execute on function cast_answer_vote(uuid, uuid, uuid, uuid, integer) from public;
grant execute on function cast_answer_vote(uuid, uuid, uuid, uuid, integer) to anon, authenticated;

alter publication supabase_realtime add table answer_votes;

drop table answers;
