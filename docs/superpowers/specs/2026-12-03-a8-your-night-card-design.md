# A8: "Your night" card

Source: [Guest Experience & Branding Backlog](https://claude.ai/artifact/EHvSFwJhDBmj9ZcQoWMpS9), A8.
Depends on: [A3](2026-12-03-a3-requested-by-design.md), [A4](2026-12-03-a4-auto-seat-design.md), [A4b](2026-12-03-a4b-table-majority-design.md), [A6](2026-12-03-a6-pre-event-page-design.md), [A7](2026-12-03-a7-recap-design.md).

## Intent

Show a guest their own context for tonight, during the event and on the recap. Other apps must be able to add to the card.

## Scope

### Extensible card

- Each app contributes a section: a pure function in `lib/domain` that takes the guest's identity, the phase and that app's data, and returns zero or more lines (text, optional link).
- The card renders a list of sections in a fixed order. Adding an app means adding a section, with no change to the card.
- No lines means no card.

### Sections

| Section | Live | After the event |
| --- | --- | --- |
| Seating | "Table 7" with "Find it" link | "Table 7", no link |
| Trivia | Table's rank while a session runs | Table's final rank |
| Song requests | "Your request is #3" | "Your song was played", when it was |

- The table is the A4 effective table (manual pick, else assigned seat). Freeform and anonymous guests see their picked table.
- Rank counts only revealed questions.

### Your requests

- Songs the guest asked for, including anonymous ones. Upvotes don't count.
- Migration: `song_requests.requester_voter_id uuid null`, the A3 device ID, saved on creation or claim.
- A request also counts if its `requester_guest_id` matches the guest.
- With several, show the best ranked (or a played one after the event) and "and N more".
- Only the first requester is stored. A later request for the same song is a vote and does not count.

### Placement

- `/event/[code]` in the live phase, and the public recap.
- Not shown pre-event, or on the private-mode thank-you card. The private recap shows it once the password passes.
- Updates in realtime.

## Not in v1

- Per-guest trivia stats.
- Sharing or exporting the card.
- DJ settings to reorder or hide sections.
- Third-party plug-ins. "Extensible" means within this codebase.

## Approaches

What counts as "your request":

1. **Asked for, including anonymous (picked).** Needs one column.
2. **Asked for or upvoted.** More guests see a line, but "your" is looser.
3. **Name or guest record only.** No schema change, but anonymous requesters see nothing.

## Testing

- Vitest: each section by phase and identity, and card assembly.
- Playwright: a linked, seated guest with a request sees three lines; no "Find it" after the end.

## Done when

A linked, seated guest who has made a request sees all three lines, and a new section can be added without editing the card.

## Calls made while writing (check these)

- The card also appears on the recap, with final values.
- A request that was never played shows no line after the event.

## Left to the builder

Section interface shape, ordering mechanism and layout (design tokens only).
