# DJ Live Trivia App — Design Spec

## Context

Larger goal: mirror a "day-of wedding" platform offering multiple purpose-built
apps per event (guest app, vendor/run-sheet app, planner dashboard, etc). This
spec covers the **first sub-app only**: an emcee/DJ tool for running live
trivia with the audience during a wedding. Other sub-apps are out of scope
and will get their own spec later.

## Purpose & success criteria

- DJ runs a live trivia round during a reception; guests participate from
  their phones, no app install.
- Success = a DJ can create an event, write trivia questions, start a session,
  advance through questions live, and guests/audience see synced state in
  real time (question, answer tally, correct-answer reveal, leaderboard).

## Scope (v1)

In scope:
- Single game type: trivia (multiple choice). No other game templates yet.
- Three route groups, all live for v1:
  - `/dj` — authenticated DJ dashboard: create event, author questions,
    define tables, run session (advance/reveal).
  - `/play/[sessionCode]` — guest view, no auth. Guest picks a **table**
    from a list instead of entering a name, then answers live questions.
  - `/display/[sessionCode]` — public, read-only big-screen mirror of the
    live session state (current question, live tally, reveal, leaderboard).
    No controls.
- Multi-event from day one: one DJ account can run many events (weddings),
  each with its own join code and isolated data.

Out of scope (deferred):
- Non-trivia game types (newlywed game, polls, song requests, etc).
- Guest accounts/identity — guests are only ever identified by table.
- Any reconnect/offline resilience beyond "refetch current state on load."
- Scoring curves, timers, or anti-cheat — correctness is binary, no timing
  pressure in v1.

## Stack

- Next.js (App Router) for all three route groups.
- Supabase: Postgres for data, Supabase Realtime for live sync, Supabase Auth
  (magic link/email) for DJ accounts only. Single vendor — no separate
  WebSocket server to operate.

## Data model

- `events` (id, dj_user_id, name, join_code)
- `tables` (id, event_id, label) — DJ defines these per event (e.g. "Table 1")
- `questions` (id, event_id, order, text, choices jsonb, correct_choice_index)
- `sessions` (id, event_id, status, current_question_id) — one live run-through
  of an event's questions
- `answers` (id, session_id, question_id, table_id, choice_index, answered_at)
  — unique on `(session_id, question_id, table_id)`, upsert on conflict (last
  write from a table wins; handles multiple phones at one table)

Guests never get their own row/account. A guest's browser holds `table_id` in
local storage for the duration of the session; all answers are attributed to
the table, not the individual.

## Realtime flow

1. DJ clicks "next question" → update `sessions.current_question_id`.
2. Supabase Realtime pushes the row change → `/play` and `/display` clients
   subscribed to that session re-render with the new question; guest's prior
   selection clears.
3. Guest selects an answer → upsert into `answers`.
4. Realtime pushes the insert/update → `/dj` and `/display` subscriptions
   increment the live per-table tally.
5. DJ clicks "reveal" → broadcast correct-answer state → `/play` and
   `/display` show correct/wrong; leaderboard (aggregate correct answers
   grouped by `table_id`) recomputes via a plain query (no need for a
   streaming aggregate at this scale).

## Edge cases

- Duplicate/multiple answers from the same table on the same question:
  resolved by the unique constraint + upsert — last submission from that
  table wins.
- Guest refreshes or reconnects mid-session: client re-fetches current
  question and that table's existing answer from the DB on load; it does not
  rely on replaying missed socket events.
- DJ advances past a question before a table answered: no penalty, that
  table simply has no `answers` row for that question.

## Testing

- Core logic to unit test: upsert-on-conflict answer resolution, leaderboard
  aggregation query, question-advance/reveal state transitions.
- Realtime sync (DJ→guest→display round trip) is best verified manually in
  browser during this iteration; not worth a full e2e harness yet.
