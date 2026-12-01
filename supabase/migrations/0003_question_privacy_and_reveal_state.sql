-- supabase/migrations/0003_question_privacy_and_reveal_state.sql

-- I3: persist which question has been revealed so displays/guests that (re)connect
-- after a reveal can recover the correct answer instead of showing it only to
-- browsers that were connected live when the reveal happened.
alter table questions add column revealed_at timestamptz;

-- C1: RLS is row-level, not column-level. The old "public reads questions" policy
-- let any anon client (the anon key is shipped to every guest browser) select
-- correct_choice_index directly via PostgREST, regardless of what the Next.js
-- layer stripped out of server-rendered payloads.
--
-- Replace it with:
--   1. A row-level policy that only allows the base table (including
--      correct_choice_index) to be read once a question has actually been
--      revealed — at that point the answer is public knowledge anyway, and the
--      reveal-gated API route (/api/questions/[questionId]/correct-answer) relies
--      on being able to perform this same read as the anon role.
--   2. A public-safe view, `questions_public`, that never exposes
--      correct_choice_index (at any point, revealed or not) for use by the
--      guest-facing /play and /display pages' question lists.
drop policy "public reads questions" on questions;

create policy "public reads revealed questions" on questions
  for select using (revealed_at is not null);

create view questions_public as
  select id, event_id, "order", text, choices, revealed_at
  from questions;

grant select on questions_public to anon, authenticated;
