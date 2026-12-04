# A4b: Table majority answers

Not in the backlog. Added during Epic A specs.
Depends on: [A3](2026-12-03-a3-requested-by-design.md) (`voterId`), [A4](2026-12-03-a4-auto-seat-design.md).

## Intent

Today the last phone to tap overwrites the table's answer, which is confusing. A table should arrive at one answer together.

## Scope

### Data

- New `answer_votes`: `session_id`, `question_id`, `table_id`, `voter_id`, `choice_index`, `updated_at`. Unique on `(session_id, question_id, voter_id)`.
- It replaces `answers`, which is dropped along with its rows.

### Rule

A pure function in `lib/domain` turns votes into one answer per table and question:

- The choice with the most votes wins.
- On a tie, the choice that reached that count first wins (the one whose latest vote is oldest).
- Re-tapping the same choice does not change `updated_at`.

Leaderboard, DJ session view and display all use this result.

### Play

- Each phone votes, and can change its vote until the DJ reveals.
- The phone shows the live split for its own table and the current table answer. It updates in realtime.
- The server rejects votes for a question that is revealed or not current.
- A guest who switches table mid-question has their vote move with them.

```
Table 7
[A] Abba      3   ← your pick
[B] Queen     1
Table's answer: A
```

- After reveal, correct or wrong refers to the table's answer.

### DJ and display

A table counts as "answered" once it has one vote. Choices stay hidden on `/display` until reveal, as today.

## Not in v1

- Individual teams or per-guest scores. The per-voter rows leave room for both.
- Countdown timer or lock-in button.
- Stopping guests from switching tables.

## Approaches

1. **Table majority (picked).** Everyone plays and no handover is needed. One person with two devices gets two votes.
2. **Captain.** Smaller, but others only watch and takeover can be abused.
3. **Captain with suggestions.** Best group feel, most work.

## Testing

- Vitest: majority, ties, vote changes, table switches, leaderboard input.
- Playwright: two devices at one table, split votes, then reveal.

## Done when

Several phones at one table see the same table answer, and scoring uses it.

## Calls made while writing (check these)

- Existing answers are dropped, not converted.
- Votes follow a guest who switches table.

## Left to the builder

Realtime wiring and layout (design tokens only).
