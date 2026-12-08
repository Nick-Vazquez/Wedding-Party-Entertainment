# 03 — DJ web layout: using desktop width for pre-event planning

**Raised:** 2026-12-07
**Status:** Decided 2026-12-07, including the Settings relocation and rename (D6). Navigation and D6 implemented in Wave 1C; the Planning workspace (option D) in Wave 2A.
**Standards recorded:** S5, S6, S7, S8, S9, S10, S11, S12

## Implemented (Wave 1C, 2026-12-08)

Decisions 2–4, option E and the D6 relocations are built. See [implementation-log](implementation-log.md) D-28 to D-35.
- **Navigation:** `components/patterns/SectionNav` (labelled sidebar at `xl`, icon rail with tooltips at `lg`, current-section trigger plus left drawer on phone).
- **Default tab:** `/dj/[eventId]` lands on Planning, Live, or **Export after the end** (D-28). Deep links never redirect.
- **Rename:** the route is `/details`; `/settings` 308-redirects (D-29).
- **Shell width:** sidebar plus content up to 1536px; form pages cap themselves (D-30).
- **D6:** requester names (merged into Never / During event / Always, D-31) on Song Requests; display rotation and Spotify queue on Live; Recap on Export. Tables and seating moved in Wave 1B.

**Deferred:**
- "Event details" as a page heading: the tabs have no page headings yet (D-35).

## Implemented (Wave 2A, 2026-12-08)

Decisions 1 and 5 and option D are built, with triage 01 folded in. See [implementation-log](implementation-log.md) D-40 to D-45.
- **Sub-tabs:** `/planning/run-of-show`, `/planning/questionnaire`, `/planning/songs` (`components/patterns/SubTabs`); `/planning` redirects to Run of show (D-40).
- **Lists and editors (option C):** run-of-show items (`?item=`) and questions (`?question=`) open in `RowEditor`; rows are read-only and questions show the couple's answer. Song notes stay inline (S5 exception) (D-41, D-42).
- **Changes rail:** `RowEditorLayout`'s new `aside` slot at wide, hidden while an editor is open. Hover or focus highlights the target row; a change for another sub-tab offers "Go to" rather than switching on hover. Apply flashes the rows it changed. Below wide: a banner opening a sheet or overlay panel (D-43). Dismiss is new (D-44).

## Decisions (2026-12-07)

1. **Planning:** sub-tabs plus a changes rail (option D).
2. **Navigation:** a phase-grouped sidebar (option E). Mobile uses the **same grouped style, collapsible**, instead of the horizontal tab strip.
3. **Default tab follows the event phase:** Planning before the event, Live on the night.
4. **Settings holds general event details only.** Everything else moves to where its data lives, and the tab is renamed (D6).
5. **Rail vs. editor:** the editor covers the rail while open. No three-column `2xl` layout.

## Gripe

DJs plan before the event on a laptop or desktop. The DJ pages, especially pre-event planning, should make good use of that screen space instead of being a stretched phone layout.

## Current behaviour

- **Shell** (`app/dj/[eventId]/(tabs)/layout.tsx`): one centred column, `max-w-5xl` (1024px), at every width. On a 1440px laptop about 30% of the width is empty margin; on a 1920px monitor it's about 47%.
- **Navigation** (`components/DjEventTabNav.tsx`): up to 7 horizontal tabs: Settings, Live, Guests, Planning, Trivia, Song Requests, Export. The order mixes phases:
  - Settings is first, though it's mostly touched once.
  - Live (event night) sits between setup tabs.
  - On mobile the tab strip scrolls sideways, so tabs past the fold are invisible.
- **Planning** (`app/dj/[eventId]/(tabs)/planning/page.tsx`): four stacked cards in one column: Changes from the couple, Run of show, Questionnaire, Songs. These sections refer to each other:
  - Questionnaire questions target run-of-show **moments**.
  - The Changes panel applies couple answers **into** run of show and song lists.
  - Reviewing a change means scrolling between a card at the top and the card it changes, possibly thousands of pixels apart.
- **Row editing**: always inline (questionnaire rows expand; guest rows are permanent forms). Nothing uses a side panel or sheet yet.

## Options

### A. Widen the column

Raise `max-w-5xl` to `max-w-7xl` and stop there. Cheap, but it fixes nothing: wider cards with the same stacking, and long text lines become harder to read. **Rejected** as a strategy, though some widening comes with B and C.

### B. Card grid (dashboard)

Lay planning cards out in 2 columns at `xl`. Uses the width, but pairs sections arbitrarily (Questionnaire next to Songs?), and reading order becomes ambiguous. **Rejected.**

### C. List and detail (side panel) everywhere a list has row editors

The list stays on the left; the selected row's editor docks on the right. Covers Guests and Tables (decided in 02), run-of-show items, questionnaire questions, trivia questions and song notes. This is S5. **Recommended** as the base pattern.

### D. Planning workspace: spine plus review rail

Planning gets its own structure on top of C:

```
xl (≥1280), when the couple has pending changes
┌ Planning ─────────────────────────────────────────┐┌ Changes from the couple (3) ┐
│ [Run of show] [Questionnaire] [Songs]             ││ First dance                  │
│                                                   ││   - Perfect — Ed Sheeran     │
│ 6:00  Grand entrance                         ›    ││   + Lover — Taylor Swift     │
│ 6:15  First dance   ← highlighted by the change   ││   [Apply]  [Dismiss]         │
│ 6:20  Welcome speech                         ›    ││ Do not play                  │
│ …                                                 ││   + Macarena                 │
└───────────────────────────────────────────────────┘└──────────────────────────────┘
```

- **Planning sub-tabs** (Run of show, Questionnaire, Songs) instead of one stacked page. Each is a full-width C list with a side-panel editor. The sub-tab is in the URL (`/planning/run-of-show`, or `?section=`), so it's linkable and Back works.
- **The Changes panel becomes a right rail (an inbox).** It shows while changes are pending and disappears when there are none. Hovering or focusing a change highlights its target row in the current sub-tab and switches sub-tab if needed. Applying a change visibly updates the row next to it. Seeing what changed beside where it lands is the main value of desktop width for planning.
- **Conflict:** the rail and an S5 side panel both want the right edge. Rule: the editor takes precedence and covers the rail while open. Closing the editor brings the rail back.
- Below `xl`: the rail becomes a banner ("3 changes from the couple · Review") at the top of Planning. It opens the changes in a sheet on mobile or an overlay panel at `lg`.

**Recommended** for Planning.

### E. Side navigation grouped by phase (S6)

At `lg` and up, the horizontal tabs become a left sidebar grouped by when the DJ uses them:

```
Plan            Event night      Event
  Planning        Live             Settings
  Guests          Trivia           Export
                  Song Requests
```

- Grouping fixes the mixed-phase order without hiding anything, and a vertical list has room for 7+ items plus the Planning changes dot.
- Below `lg` (decided): the same grouped list in a collapsible drawer, replacing the horizontal tab strip.
  - The trigger is the **current section name** in the header ("Live ▾"), not a bare hamburger. The DJ always sees where they are, and the trigger says what it opens.
  - Event night costs an extra tap to switch Live ↔ Trivia, compared with visible tabs. Mitigation: the drawer opens with the current phase group expanded and first.
  - Use the `@base-ui/react` drawer from the left. Selecting an item navigates and closes the drawer.
- Cost: about 200px of width. On `lg` (1024px) that's tight next to a side panel, so the sidebar collapses to icons at `lg` and expands at `xl`. Icons need labels: tooltip plus `aria-label`.
- **Default tab by phase (decided):** Planning before the event, Live on the night.
  - `lib/domain/eventPhase` already computes the phase, including the DJ's override.
  - Apply it only on entry (`/dj/[eventId]` redirects). Never redirect a deep link: `/dj/[eventId]/guests` opens Guests.

### D6. Settings becomes general event details only, renamed "Details" (decided)

Applies S9: a setting lives where the thing it controls lives. Approved home for each current Settings card:

| Settings card today | Moves to | Why |
|---|---|---|
| Event details (name, subtitle, start) | **Stays** | Event identity |
| Join code, QR code, QR logo | **Stays** | How guests reach the event; event-wide |
| Header logo, DJ footer | **Stays** | Branding on every guest page |
| Apps (Trivia, Song Requests) | **Stays** | Turns whole tabs on and off |
| Guest pages → Phase override | **Stays** | Event-wide; drives the phase-based default tab |
| Tables, floorplans | Guests | Decided in 02 |
| Guest pages → Seating published | Guests | Decided in 02 |
| Guest pages → Requester names before the event | Song Requests | Controls request visibility |
| Song request names | Song Requests | Same control family. **Merged** with the row above into one choice: "Requester names: never / during event / always". |
| Spotify queue on public display | Live | Controls the projector |
| Display (rotation, scene seconds) | Live | Controls the projector |
| Recap | Export | Post-event output |

Rename options for what's left:
- **"Event"**: short, but it's also the sidebar group name.
- **"Event details"**: descriptive, the same name as its first card.
- **"Details"** inside the "Event" group: reads as "Event › Details".

Decided: **"Details"** in the sidebar group "Event", shown as **"Event details"** wherever the label stands alone (the mobile header trigger, the page title). The group keeps the name "Event" (Details, Export).

## Platform notes

- **Selection lives in the URL, replaced and never added to history (S7).** The open editor is `?guest=<id>`, `?item=<id>`, and so on, written with `router.replace` only.
  - This gives deep links and survives `router.refresh()` without filling history during an editing session.
  - System back closes an open surface through `CloseWatcher` where supported (Android Chromium). Elsewhere back navigates away, guarded by a dirty-editor warning. See S7.
- **Bottom sheet and the iOS keyboard.** iOS Safari doesn't resize the layout viewport when the keyboard opens, so a `position: fixed; bottom: 0` sheet ends up **behind** the keyboard.
  - Size the sheet with `dvh`.
  - Listen to `window.visualViewport` `resize` to lift the sheet above the keyboard, and scroll the focused input into view.
  - Android Chrome supports `<meta name="viewport" content="..., interactive-widget=resizes-content">`, which resizes the layout viewport instead. iOS ignores it, so the `visualViewport` handling is still needed.
- **Primitives:** `@base-ui/react` 1.9 (already a dependency) ships `drawer` (bottom sheet, swipe to dismiss) and `dialog`. Wrap both in the shared `RowEditor` building block (S12).
- **Breakpoint detection:** use CSS for layout. Where the component tree must differ (sheet vs. docked panel), use `matchMedia('(min-width: 1024px)')` after mount, and render the server default as the mobile layout. Otherwise desktop users see a flash or a hydration mismatch.

## Test gap

- `RowEditor` breakpoint switch: component test with `matchMedia` mocked.
- URL selection (S7): e2e. Open a guest, then switch rows: `history.length` doesn't grow. Reload with `?guest=<id>` and the editor reopens.
- iOS keyboard handling can only be verified on a real device or simulator. It's in [device-qa-checklist](device-qa-checklist.md).
