# UX interactions spike

A design pass on mobile web interaction problems. Each problem gets the same treatment: the issue, the solution options, a decision, and any standard that comes out of it. Standards live in [standards.md](standards.md).

## Interaction docs

| # | Topic | Status |
|---|---|---|
| 01 | [Song entry: manual entry as a reversible next step](01-song-entry.md) | Decided; implemented (Wave 1A) |
| 02 | [Guests pane: bounded list, search, tables move in](02-guests-pane.md) | Decided; implemented (Wave 1B); mobile table filter done in 05 |
| 03 | [DJ web layout: using desktop width for pre-event planning](03-dj-web-layout.md) | Decided; implemented (Waves 1C and 2A) |
| 04 | [Trivia host controls: one primary step, deliberate navigation, answered-table avatars](04-trivia-host-controls.md) | Decided; implemented (Wave 2B) |
| 05 | [Mobile table filter on the Guests pane](05-mobile-table-filter.md) | Decided; implemented (Wave 2C) |

Also: [device QA checklist](device-qa-checklist.md), for behaviour only visible on real phones.

Implementation: [implementation-log.md](implementation-log.md) records what was built on branch `worktree-ux-interactions` (docs 01 to 05, including the Planning workspace) and every decision made along the way.

## Backlog from bug triage (`../bug-triage-dec-7/`)

| Interaction type | Source | Gripe |
|---|---|---|
| Primary progression control | 02 | Next and Reveal are independent. Next silently skips the reveal, and there's no back. Want one state-labelled primary button, with skip and back as deliberate secondary actions. |
| Live response status | 04 | The tally lists every table as text. Want only answered tables, as avatars, with a correct/incorrect badge after reveal. Badge needs a non-colour cue; must work on the projector and the phone. |
| Read vs. edit in list rows | 01 | Collapsed questionnaire rows never show the saved answer, and answers vanish from the UI after apply. Standard S4 (from doc 02) covers it. |
| Ordering human labels | 03 | Tables sort as `1, 10, 2`. Needs natural sort as a shared rule. |

Patterns that repeat across the triage docs (candidate standards):
- Data must not disappear on a state change.
- Actions that broadcast to every screen need a guard.
- Never use colour alone for status.
- One shared formatter or comparator per concern.
