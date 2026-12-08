# 04 — Trivia tally: show answered tables as avatars with correct/incorrect status

**Reported:** 2026-12-07, manual testing
**Status:** Fixed 2026-12-08 (Wave 2B, [ux-interactions doc 04](../ux-interactions/04-trivia-host-controls.md), implementation log D-46 to D-51). This was an enhancement, not a defect.

## Current behavior

`components/AnswerTally.tsx` renders "N / M tables have answered", then one text row per table for every table, answered or not: `Table 3: answered` / `Table 4: not yet`. It never shows correctness.

## Desired

- Show only tables that have answered the current question.
- Render each as an avatar (a circle with the table number inside).
- After reveal, each avatar carries a status badge: correct or incorrect.

## Where it's used

`AnswerTally` is shared by two surfaces, and both need the change:

- DJ: `app/dj/[eventId]/session/SessionControl.tsx`. Tally is built client-side from `useTableAnswers(sessionId)` + `tables`.
- Display (projector): `app/display/[sessionCode]/scenes.tsx:89` `TriviaScene`. Tally comes from the server snapshot (`lib/db/displaySnapshot.ts:108`).

## Data gaps

- The tally shape is `{ label, hasAnswered }`. There is no choice and no correctness field, so the component can't badge anything yet.
- DJ side: everything needed is already on the client. `answers` has `choiceIndex` per table and question; `questions` has `correctChoiceIndex`; `revealedIds` gives reveal state. Compute `correct: boolean | null` (null until revealed).
- Display side: the snapshot already gates `question.correctChoiceIndex` to `status === 'revealed'` (`displaySnapshot.ts:106`) and has per-table `answers`. Extend each tally entry with `correct: boolean | null` under the same gate. Never send correctness before reveal: the display is public and guest phones can read the snapshot path.
- Ordering depends on finding 03. Avatars should use the shared natural-sort comparator so they don't render "10" before "2".

## Fix notes

- Change the tally type to `{ label: string; correct: boolean | null }[]` holding answered tables only, and compute it in one domain helper (for example `lib/domain/display.ts`) used by both the DJ page and the snapshot, so the two can't drift.
- Keep the "N / M answered" count. It needs the total table count, so pass `total` separately once unanswered tables are filtered out.
- Labels can be non-numeric ("Head table"), so the avatar needs a truncation or initials fallback.
- The status badge needs a non-colour cue (icon plus accessible label) for accessibility and projector contrast. Per the product decision of no accent colour, use semantic success and destructive tokens only.

## Test gap

Add a domain test for the tally helper: unanswered tables excluded; `correct` is null before reveal and true/false after; output sorted naturally. Add a snapshot test asserting that correctness is absent while `status = 'running'`.
