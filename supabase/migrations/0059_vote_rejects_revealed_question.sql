-- D3 (ux-interactions doc 04): the host can go back to a question, landing it in
-- 'revealed'. Votes on a question whose answer has been shown must stay closed even
-- if a session is ever put back to 'running' on it (stale client, manual fix-up), so
-- the RPC also requires questions.revealed_at is null. Otherwise identical to 0047.
-- create or replace keeps the existing grants (0028).
create or replace function cast_answer_vote(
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
    or event_has_ended(v_event_id)
    or not exists (select 1 from tables where id = p_table_id and event_id = v_event_id)
    or not exists (
      select 1 from questions
      where id = p_question_id and event_id = v_event_id
        and revealed_at is null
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
