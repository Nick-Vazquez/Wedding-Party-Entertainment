# 05 — Mobile table filter on the Guests pane

**Raised:** 2026-12-07, follow-up from [02](02-guests-pane.md), decision 6
**Status:** Decided 2026-12-08 (made autonomously during implementation; see the implementation log, D-39)
**Implemented:** 2026-12-08, Wave 2C (implementation log D-52 to D-55). `components/patterns/ChipRow` on `ScrollStrip` (S13), the shared filter in `GuestsWorkspace`, and the composed copy in `lib/domain/guestList.ts` (`filterSummary`, `emptyGuestsMessage`). Added beyond the doc: with a table filter active, the "Add "{q}"" shortcut pre-selects that table in the add form (D-53).
**Standards recorded:** S17 (search filters as you type, adopted from the candidate list)

## Gripe

At the Phone tier the Guests list has search but no table filter. The rail (Wide) and the `<select>` (Desktop) from 02, D7 don't exist on phones, so a DJ can't answer "who's at Table 4?" in one tap. Searching for "4" also matches every guest at tables 14, 24 and so on.

## Options

| Option | Taps to filter | Shows the current filter | Cost |
|---|---|---|---|
| A. Horizontal chip row above the list | 1 | Yes, the selected chip | Scrolls sideways past about 6 tables |
| B. Filter button that opens a sheet | 2–3 | Only as a badge on the button | Hides the state behind a control |
| C. Reuse the Desktop `<select>` | 2 (native picker) | Yes, as text | Works, but iOS's picker wheel is slow for 20+ items, and it's a different pattern from the rail |

**Decision: A, a chip row.** One tap, and the state is always visible. Weddings have about 10–30 tables, which is fine in a scrolling row with S13 edge cues. B hides the state, and C is the clumsy native picker.

## Target layout (phone)

```
┌ Guests (142 · 9 unassigned) ─────────────┐
│ [ Search guests or tables          (⊗) ] │
│ ‹ [All] [Unassigned 9] [1 8] [2 10] [Head 6] › │  chip row, scrolls sideways, edge fades
│ [ Guest name     ] [Table ▾] [Add]        │
│ ┌──────────────────────────────────────┐ │
│ │ …                                    │ │
└──────────────────────────────────────────┘
```

## Rules

- Chips: `All`, `Unassigned` (with its count), then one chip per table in natural order, each with its guest count. Single-select. The selected chip is filled and has `aria-pressed="true"`. Chips are at least 44px tall.
- The chip row sits **outside** the scroll area with the other controls (S3), and gets edge fades in each direction where it overflows (S13, via `useOverflowCues` on the x axis). Selecting a chip scrolls it into view.
- **Filter and search compose (S17):** the list shows guests matching the table filter **and** the search text. The header count and the "No guests match" empty state both describe that combination ("No guests at Table 4 match "ana"").
- The filter is shared across tiers. The chip row (Phone), the `<select>` (Desktop) and the rail (Wide) all read and write the same value, so resizing or rotating keeps it. That replaces Wave 1B's "the table filter is ignored on phones" (D-21).
- A table that gets deleted while it's the active filter falls back to `All`, as before.

## S17. Search filters as you type (adopted from the candidate list)

An admin list filter:
- Matches case- and accent-insensitively on substrings.
- Has no submit button.
- Uses an S1 clear.
- Offers "Add "{q}"" when nothing matches.
- **Composes with any other active filter, using AND.** Empty states and counts describe the combination.

The guest request search (`RequestsPlayClient`) stays submit-to-search. It queries an external catalog with rate limits, not an in-memory list, so S17 doesn't apply to it.
