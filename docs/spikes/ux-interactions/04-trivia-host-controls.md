# 04 — Trivia host controls: one primary step, deliberate navigation, answered-table avatars

**Raised:** 2026-12-07, bug triage [02](../bug-triage-dec-7/02-trivia-host-navigation.md) and [04](../bug-triage-dec-7/04-trivia-answered-table-avatars.md)
**Status:** Decided 2026-12-08 (made autonomously during implementation; see the implementation log, D-38)
**Standards recorded:** S15 (one state-labelled primary action), S16 (live status uses a non-colour cue)
**Implemented:** 2026-12-08, Wave 2B (implementation log D-46 to D-51). Transitions in `lib/domain/session.ts`, `POST /api/sessions/[id]/advance` (primary step, server-decided) and `POST /api/sessions/[id]/goto`, migration `0058_vote_rejects_revealed_question.sql`, tally helper `lib/domain/answeredTally.ts`.

## Gripe

- Next and Reveal are separate buttons. Next skips the reveal without saying so, and the host has no way back.
- The tally lists every table as text. The host wants only the tables that have answered, as avatars, with correct or incorrect shown after the reveal.

## Who uses this, and where

The host runs trivia from `app/dj/[eventId]/session` on a phone, usually one-handed, often while also mixing. Every action broadcasts to every guest phone and to the projector. So:
- The common path (reveal, next, reveal, next) must be one button in the same place, reachable with a thumb.
- Anything that breaks the rhythm (skip, back, jump) must be a deliberate, differently-placed action. It shouldn't be one mis-tap away from the primary.

## Target layout (phone)

```
┌──────────────────────────────────────┐
│ Question 3 of 10          ● Live     │
│ Which band recorded "September"?     │
│                                      │
│ 7 / 12 tables answered               │
│ (1)(2)(4)(7)(10)(HT)(12)             │   avatars, natural sort
│                                      │
│ [‹ Previous]   [Questions ▾]  [Skip ›]│  secondary row: outline, smaller
│                                      │
│ Leaderboard …                        │
├──────────────────────────────────────┤
│ [        Reveal answer         ]     │  primary: sticky bottom, ≥48px
└──────────────────────────────────────┘
```

After the reveal, the avatars get badges: `(1✓) (2✗) (4✓)…`. The primary button reads `Next question`, or `Finish trivia` on the last question.

At `lg` and up, the primary button sits inline under the question instead of sticking to the bottom, and the question list shows as a side column (S11: a summary rail on wide, an overlay on desktop, a sheet on phone).

## Decisions

### D1. Primary button is a state machine, labelled by what it will do (S15)

| Session state | Primary label | Effect |
|---|---|---|
| `pending` | Start trivia | First question goes to `running` |
| `running` | Reveal answer | Same question goes to `revealed` |
| `revealed`, not last | Next question | Next question goes to `running`, or to `revealed` if it was already revealed |
| `revealed`, last | Finish trivia | `finished` |
| `finished` | Trivia finished (disabled) | none. I1 stays: a stray tap can't restart. |

The label always says what happens next, never the current state. A pending request disables the button and shows the present participle (`Revealing…`).

### D2. Deliberate navigation: Previous, Skip, and a question list

- **Previous** goes to the previous question in order.
- **Skip** moves to the next question **without** revealing. The label says it skips; it never says "Next".
- **Questions** opens the question list (a sheet on phone, a column on wide). Each row shows its number, text and status (`Revealed ✓`, `Skipped`, `Current`, or nothing for not reached yet). Tapping a row goes to that question.
- **Landing rule:** going to a question already revealed lands in `revealed` (view-only, no re-voting). Going to an unrevealed question lands in `running`.
- **No confirmation modal.** These actions aren't destructive: everything they do can be undone with another navigation. Separating them from the primary, using a weaker style and labelling them clearly is the guard. A modal on every skip would slow a live show for no protection.
- From `finished`, the question list still works. Picking a question resumes the session at that question, which is the explicit way to recover a finished round. Previous also works from `finished` and lands on the last question.

### D3. Votes on a revealed question are rejected by the database

Going back must never reopen voting on an answer guests have already seen. The app sends `revealed` for those questions (D2), but the vote RPC also checks `questions.revealed_at is null`, so a stale guest client can't vote either. That needs a new migration (0058 or later).

### D4. Answered tables as avatars (S16)

- Only tables that have answered the current question are shown, as circles in natural sort order. The count stays: "7 / 12 tables answered".
- Avatar text: the label when it's 3 characters or fewer ("1", "12", "VIP"). Otherwise the initials of up to 3 words ("Head table" becomes "HT"), or the first 3 characters. The full label goes in the accessible name and the tooltip or title.
- After the reveal, each avatar carries a badge with a ✓ or ✗ icon on the success or destructive token. The accessible name becomes "Table 3, correct". No colour-only status (S16). There's no event accent colour (product decision), so only semantic tokens are used.
- The display (projector) uses the same component at a larger size. Correctness is computed server-side for the display snapshot and only once `status = 'revealed'`. Guest phones can read the snapshot path, so correctness must never ship early.
- A single domain helper builds the tally for both the DJ page and the display snapshot, so they can't drift.

## Standards

### S15. One state-labelled primary action for a sequence

A screen that walks through a sequence (trivia, a run of show) has **one** primary button. It's labelled with what it will do next, and it stays in a fixed place: sticky bottom on phone, inline from `lg` up. Stepping out of the sequence (back, skip, jump) uses separate secondary controls that read differently and never sit where the primary was.

### S16. Live status never relies on colour alone

Status shown live (correct or incorrect, answered, on air) pairs colour with an icon or text and carries an accessible name. It must read on a projector and to colour-blind users.

## Test gap

- Pure transition function: start, reveal, next, finish; skip; previous; go to a revealed question lands `revealed`; go to an unrevealed question lands `running`; `finished` is sticky for the primary step.
- Tally helper: excludes unanswered tables, `correct` is null before the reveal, natural sort, avatar text fallback.
- Snapshot: no correctness while `running`.
- RPC: a vote on a revealed question is rejected (e2e or SQL test).
- e2e: reveal → next → previous lands on a revealed question, and a guest can't change their vote there.
