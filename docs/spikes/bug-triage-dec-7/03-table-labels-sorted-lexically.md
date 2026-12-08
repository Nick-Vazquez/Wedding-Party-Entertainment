# 03 — Table numbers sorted alphabetically, not numerically

**Reported:** 2026-12-07, manual testing
**Status:** Fixed 2026-12-07 (ux-interactions Wave 0, [implementation-log](../ux-interactions/implementation-log.md) D-11). `naturalCompare` in `lib/domain/naturalSort.ts`; `listTablesForEvent` and the leaderboard tie-break use it.

## Symptom

Tables list as `1, 10, 11, 2, 3 …` instead of `1, 2, 3, … 10, 11`.

## Root cause

`tables.label` is `text` (`supabase/migrations/0001_init.sql:13`). Labels are free text, so they can be "12", "Table 12", or "Head table". Every sort compares them as strings:

- `lib/db/tables.ts:21` `listTablesForEvent` uses `.order('label')`, a Postgres text sort. It feeds:
  - DJ session control: the "Tables:" line and the answer tally (`app/dj/[eventId]/session/SessionControl.tsx`)
  - Display snapshot tally (`lib/db/displaySnapshot.ts:68,108`), rendered by `TriviaScene`
  - any other caller of `listTablesForEvent` (seating, table finder, etc.)
- `lib/domain/leaderboard.ts:15`: the tie-break `a.label.localeCompare(b.label)` is also lexical, so tied tables rank "10" ahead of "2".

## Fix notes

- Use natural sort, not an int cast, because labels are not guaranteed numeric. In JS that is `a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })`.
- Put one shared comparator in `lib/domain` (for example `compareTableLabels`). Use it in `listTablesForEvent` (sort after fetch, drop `.order('label')`) and in the leaderboard tie-break.
- A DB-side alternative is an ICU collation with numeric ordering (`und-u-kn-true`) on the column or in the `order by`. It works in Supabase Postgres but needs a migration and keeps the rule out of the domain layer. JS-side is simpler.
- Grep other table-label sorts before closing: guest table pickers, seating views, the recap.

## Test gap

Add a unit test for the comparator: `['10','2','1','Head table','Table 3','Table 12']`. Add a leaderboard test where tied tables "2" and "10" order as 2 then 10.
