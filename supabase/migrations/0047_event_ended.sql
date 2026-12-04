-- Ending an event (A7). Columns are covered by the events table's existing grants.
alter table events
  add column ended_at timestamptz,
  -- Set by "Reopen": turns the 12-hour safety net off for good.
  add column reopened boolean not null default false;

-- Same rule as resolvePhase() in lib/domain/eventPhase.ts.
create function event_has_ended(p_event_id uuid)
returns boolean
language sql stable set search_path = ''
as $$
  select exists (
    select 1 from public.events e
    where e.id = p_event_id
      and (e.ended_at is not null or (not e.reopened and e.starts_at <= now() - interval '12 hours'))
  );
$$;

revoke execute on function event_has_ended(uuid) from public, anon, authenticated;
grant execute on function event_has_ended(uuid) to service_role;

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
