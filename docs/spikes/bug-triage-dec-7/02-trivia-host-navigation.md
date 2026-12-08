# 02 — Trivia host navigation: no back, skip is accidental

**Reported:** 2026-12-07, manual testing
**Status:** Fixed 2026-12-08 (Wave 2B, [ux-interactions doc 04](../ux-interactions/04-trivia-host-controls.md), implementation log D-46 to D-51)

## Symptom

- The host cannot go back to the previous question.
- The host can move on without revealing, but only by accident: "Next question" advances whether or not the current question was revealed.

Desired:
- A single primary "Next" button that walks `question → reveal → question → reveal → …`.
- Skipping a question (moving on without revealing) is a deliberate, separate action, such as a question picker or prev/next navigation, not the primary button.

## Root cause

Forward-only state machine with two independent buttons.

- `lib/domain/session.ts`: `nextQuestionId` / `advanceSession` only ever compute `sorted[currentIndex + 1]`. No previous or jump-to transition exists.
- `lib/db/sessions.ts:50` `advanceSessionInDb` is the only navigation write; `app/api/sessions/[sessionId]/advance/route.ts` takes no target.
- `app/dj/[eventId]/session/SessionControl.tsx`: "Next question" (`next()`) and "Reveal" (`reveal()`) are separate, always-enabled buttons. "Next question" does not check `status === 'revealed'`, so pressing it from `running` silently skips the reveal. That accidental skip is the behavior the user wants gated.

## Constraints the fix must respect

- **Re-voting on a revealed question.** `cast_answer_vote` (`supabase/migrations/0028_answer_votes.sql:36-38`) accepts a vote when `status = 'running' and current_question_id = p_question_id`. It does not check `questions.revealed_at`. If "back" sets the session to `running` on an already-revealed question, guests can change their vote after seeing the answer, and the leaderboard updates. Going back to a revealed question must land in `status = 'revealed'` (view-only), or the RPC must also require `revealed_at is null`. Needs a new migration either way if the RPC is touched.
- **Reveal is persisted per question** (`questions.revealed_at`, set in `revealCurrentAnswer`, `lib/db/sessions.ts:103`). Leaderboards (`computeRevealedLeaderboard`, display snapshot) count only revealed questions, so a skipped question scores nothing. That is correct, but returning to a skipped question later and revealing it must still work.
- **Finished guard (I1).** `advanceSession` keeps `finished` sticky so a stray click can't restart from Q1. Any new navigation must preserve that, or offer an explicit restart.
- **Ownership checks.** The advance route relies on RLS matching zero rows (I5). A new "go to question X" route must validate that X belongs to the session's event, not trust the client id.
- **Guests and display follow `sessions.current_question_id` / `status` over realtime.** Going back is visible to every phone and to the display, so no client-side-only navigation.

## Suggested shape (for the implementer to confirm)

- Domain: replace `advanceSession` with a pure transition function, for example `step(questions, current, status) → { questionId, status }`:
  - `running` → `revealed` (same question)
  - `revealed` → `running` (next question), or `finished`
  - plus `goTo(questionId)` landing in `revealed` if the question has `revealedAt`, else `running`
- API: `advance` does the primary step; a new `goto` route takes `{ questionId }`.
- UI: one primary button labelled by state ("Reveal answer" / "Next question"), plus a separate question list or prev/next control for deliberate navigation.

## Test gap

`lib/domain/session.ts` has unit tests for forward advance only. Add transition tests: reveal→next, skip via `goTo`, back onto a revealed question lands `revealed`, finished stays finished. Add an RPC-level test, or an e2e step, showing that a vote on a revealed question is rejected.
