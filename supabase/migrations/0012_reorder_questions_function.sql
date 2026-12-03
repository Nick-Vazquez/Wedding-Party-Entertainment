-- supabase/migrations/0012_reorder_questions_function.sql

-- C1: reordering was implemented as one supabase-js `.update()` per question.
-- Each of those is a separate PostgREST request, hence a separate transaction --
-- and 0011's DEFERRABLE INITIALLY DEFERRED unique(event_id, "order") constraint
-- only defers the uniqueness check to the commit of the SAME transaction. Across
-- separate transactions it buys nothing, so any genuine reorder (e.g. swapping
-- two adjacent questions) failed deterministically with a duplicate-key
-- violation on (event_id, "order").
--
-- Fix: do the whole permutation in ONE statement, inside one transaction, via an
-- RPC -- following 0007's precedent of pushing multi-row/bounded SQL the JS
-- client can't express into a SQL function. The deferred constraint is still
-- what makes this legal: a single multi-row UPDATE still inserts index entries
-- row by row, so the transient collision mid-statement is only tolerable because
-- the check is postponed to commit.
--
-- Deliberately SECURITY INVOKER (the `language sql` default): the app's
-- server-side code uses the anon key plus the DJ's own session cookie
-- (lib/supabase/serverClient.ts), so every other write in lib/db/questions.ts
-- already relies on the "dj manages own questions" RLS policy passing for the
-- authenticated DJ. That policy permits exactly this update, so there is no
-- reason to escalate to SECURITY DEFINER and bypass RLS here.
create or replace function reorder_questions(p_event_id uuid, p_ids uuid[])
returns void
language sql
set search_path = public
as $$
  update questions q
  set "order" = v.ord
  from (
    select t.id, (t.ord - 1) as ord
    from unnest(p_ids) with ordinality as t(id, ord)
  ) v
  where q.id = v.id and q.event_id = p_event_id;
$$;

grant execute on function reorder_questions(uuid, uuid[]) to authenticated;
