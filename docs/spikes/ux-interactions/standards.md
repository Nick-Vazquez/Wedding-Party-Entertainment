# UX interaction standards

The interaction rules for the app. Each standard links to the doc where it was decided. Status: **Adopted** (decided), **Proposed** (awaiting sign-off).

---

## S1. Inline clear on freeform inputs — Adopted 2026-12-07

**Source:** [01-song-entry](01-song-entry.md)

**Applies to:** single-line freeform text inputs where retyping costs effort. Examples: song search, artist, track search, notes, one-line display text.

**Does not apply to:**
- Short or structured fields: name, table number, codes, numbers, dates.
- Passwords.
- Multiline textareas.
- Inputs inside a submit-on-save form where clearing would read as "delete the saved value", unless that is the intent.

**Rule:**
- A circled-x (`⊗`) button sits inside the trailing edge of the field. It's muted and visible only while the field has a value.
- `aria-label="Clear {field}"`. Visual size about 20px, hit area at least 44px.
- Tapping it empties the value, clears any dependent results (search lists), and keeps focus in the input. The keyboard stays open.
- It never cancels a mode or submits. That job belongs to a separate control outside the field (see 01, D3).

**Platform notes:**
- Don't use native `type="search"` and its built-in cancel button. WebKit draws its own, Firefox draws none, and the styling can't be controlled. Build it in a shared `ClearableInput` wrapper around `components/ui/input.tsx`.
- On touch, tapping the button blurs the input first. That dismisses the keyboard and fires `onBlur` before `onClick`. On inputs that save on blur (for example song notes in `SongsSection`), this saves the old value and then clears it. Fix: `onPointerDown={e => e.preventDefault()}` on the button, so focus never leaves the input.
- On a save-on-blur field, clearing and then blurring saves an empty value (a deletion). That's acceptable because it's explicit, but it's still a delete.

---

## S2. Reversible step for fallback entry — Adopted 2026-12-07

**Source:** [01-song-entry](01-song-entry.md)

**Rule:**
- Fields only needed on a fallback path (the automatic path failed) stay hidden until the user takes a deliberate step into them.
- **Navigation:** a labelled forward arrow (`Manual →`) opens the fallback, and the same slot flips to a back arrow (`← Search`) that closes it.
  - Back discards only the fallback fields, never the primary input.
  - The forward control appears only once the primary input has a value.
- **Commit:** a separate, labelled control (`Add`). Arrows never commit.
  - The commit control stays disabled until every required fallback field has a value. While it's disabled, a visible hint under the fields says what's missing (for songs: "Add the artist to save a song that isn't in the catalog").
- **Keyboard:** Enter advances and Escape goes back. Set `enterKeyHint="next"` on fields that advance and `"done"` on the field that commits.
- **Focus:** moves into the first fallback field on open and back to the primary input on close.

---

## S3. Bounded scrolling lists — Adopted 2026-12-07

**Source:** [02-guests-pane](02-guests-pane.md)

**Applies to:** lists that can grow past one screen and share a page with other sections (guests, tables, requests).

**Rule:**
- Cap the height with `dvh`, not `vh` (for example `max-h-[60dvh]`). iOS `vh` ignores the collapsing URL bar and the on-screen keyboard.
- Keep the default scroll chaining. Don't set `overscroll-behavior: contain`, so the gesture hands off to the page at the list's end.
- Leave a non-list surface visible above or below so the page is always scrollable.
- Search, add and filter controls sit outside the scroll area.
- Overflow is always visible (S13).
- Loading: eager plus a client-side filter by default. Don't add lazy loading, pagination or virtualisation until a real list exceeds about 500 rows. Make rows light (S4) first.

---

## S4. List rows are read-only until edited — Adopted 2026-12-07

**Source:** [02-guests-pane](02-guests-pane.md). Also settles triage backlog "Read vs. edit in list rows" (bug triage 01).

**Rule:**
- A collapsed row shows the saved values (name, assignment, answer) and a `›` affordance.
- Tapping opens the editor for that row only. One row is open at a time.
- Save and remove actions live in the open editor, never on every collapsed row.
- Destructive actions follow S14.

---

## S5. Responsive editor surface — Adopted 2026-12-07

**Source:** [02-guests-pane](02-guests-pane.md), [03-dj-web-layout](03-dj-web-layout.md)

**Rule:**
- Opening a row's editor (S4) uses:
  - Below `lg` (<1024px): a **bottom sheet** (`@base-ui/react` drawer).
  - At `lg` and up: a **side panel** docked to the right edge. The list stays in place and the selected row stays highlighted.
- When a side panel opens, it covers any other right-edge surface (for example the Planning changes rail). Only one right-edge surface shows at a time.
- **Exception:** content short enough to edit in one line (a single note, a toggle) may expand inline instead.
- The open row is URL state under S7: replaced, never added to history.
- One shared `RowEditor` building block (S12) chooses the sheet or panel. Call sites never branch on the breakpoint.
- The sheet stays above the iOS keyboard: size it in `dvh` and listen to `visualViewport` `resize`.

---

## S6. DJ shell navigation — Adopted 2026-12-07

**Source:** [03-dj-web-layout](03-dj-web-layout.md)

**Rule:**
- Sections are grouped by phase: Plan (Planning, Guests), then Event night (Live, Trivia, Song Requests), then Event (Details, Export). Settings is renamed "Details", shown as "Event details" where the label stands alone.
- At `lg` and up: a grouped left sidebar, icons only at `lg` and labels at `xl`. Icons always carry a tooltip and an `aria-label`.
- Below `lg`: the same grouped list in a collapsible left drawer. The trigger is the current section name ("Live ▾"), and the drawer opens with the current phase group first.
- Entering an event lands on Planning before the event and on Live on the night (from `eventPhase`). A deep link to a section is never redirected.

---

## S7. Editing state is replaced in the URL, never added to history — Adopted 2026-12-07

**Source:** [03-dj-web-layout](03-dj-web-layout.md). This is the variation on "selection in the URL with push". Rejected: an editing session must not fill browser history.

**Two kinds of state:**

| Kind | Examples | History |
|---|---|---|
| **Navigation** | sidebar section, Planning sub-tab | Normal `<Link>` navigation. One entry per section. |
| **Editing** | open row (`?guest=<id>`), search text, table filter | `router.replace` only. **Never** adds an entry. |

**Rule:**
- Editing state still goes in the URL (via `replace`). That gives refresh survival, shareable deep links ("open Ana's row") and survival across `router.refresh()` after a save, with zero history cost.
- **Back while a sheet or panel is open:**
  - Use the `CloseWatcher` API where the browser supports it. It hooks Android's system back gesture and Escape, closing the surface **without** a history entry.
  - Where it isn't supported, back navigates away. Safari and iOS have no system back button; their edge swipe is ordinary history navigation.
  - Base UI drawers and dialogs already close on Escape. `CloseWatcher` adds the Android back gesture.
  - `CloseWatcher` was Chromium-only at the time of writing. Feature-detect it (`'CloseWatcher' in window`) and check current support before relying on it.
- **Unsaved edits are never lost to back.** If the open editor is dirty when the page is about to unload, warn with `beforeunload`. Next.js client-side navigation doesn't fire `beforeunload`, so in-app links out of a dirty editor need their own confirmation.
- Alternative considered: on open, push one guard entry and pop it with `history.back()` on close, so history is net zero after the session. Rejected: it fights the Next.js router's own history handling, and a reload mid-edit leaves a stray entry.

---

## S8. Phone layout renders first — Adopted 2026-12-07

**Source:** [03-dj-web-layout](03-dj-web-layout.md)

**Rule:**
- Layout differences are CSS first (responsive utilities on one tree).
- Where the component tree must differ (sheet vs. docked panel, drawer nav vs. sidebar), the server renders the **phone** tree. The client switches after mount using `matchMedia` against the S10 tiers.
- Never read `window` or the viewport during render. Doing so produces hydration mismatches and a flash of the wrong layout.
- Accept the one-frame swap on desktop. If it's visible, hide the tree-dependent region until mount, but never the whole page.

---

## S9. A setting lives where the thing it controls lives — Adopted 2026-12-07

**Source:** [02-guests-pane](02-guests-pane.md), [03-dj-web-layout](03-dj-web-layout.md) (D6 relocation map)

**Rule:**
- A setting sits on the same screen as the data or surface it controls: seating publish with guests, display rotation with Live, requester names with Song Requests.
- The Details tab (formerly Settings) holds only event-wide identity and access: name, date, join code and QR, branding, enabled apps, phase override.
- A setting that affects several sections stays on Details and is linked from each section it affects.

---

## S10. Layout tiers — Adopted 2026-12-07

**Source:** [02-guests-pane](02-guests-pane.md), [03-dj-web-layout](03-dj-web-layout.md)

| Tier | Width | Tailwind | Behaviour |
|---|---|---|---|
| **Phone** | < 1024px | default, `sm`, `md` | Single column. Bottom sheets. Drawer nav. |
| **Desktop** | ≥ 1024px | `lg` | Side panels overlay. Icon sidebar. Rails collapse to selects or banners. |
| **Wide** | ≥ 1280px | `xl` | Side panels and rails dock. Labelled sidebar. Multi-column workspaces. |

**Rule:**
- Responsive decisions break only at these tiers.
- `sm` and `md` may tune spacing and type but never switch interaction patterns.
- Tablets in portrait are Phone and in landscape are Desktop. That's intended.

---

## S11. Wide-screen surfaces shrink in steps — Adopted 2026-12-07

**Source:** [02-guests-pane](02-guests-pane.md) (table rail), [03-dj-web-layout](03-dj-web-layout.md) (changes rail)

Anything that only fits on Wide degrades the same way down the tiers:

| Surface | Wide | Desktop | Phone |
|---|---|---|---|
| Side panel / editor | Docked | Overlays the content from the right | Bottom sheet |
| Rail that summarises (changes inbox) | Docked column | Overlay panel | Banner ("3 changes · Review") that opens a sheet |
| Rail that filters (tables) | Docked column | `<select>` above the list | Chip row ([05](05-mobile-table-filter.md)) |
| Navigation | Labelled sidebar | Icon sidebar | Drawer |

**Rule:**
- A new wide-only surface must name its Desktop and Phone forms from this table before it ships.
- Content is never just hidden at smaller tiers.

---

## S12. Interaction building blocks — Adopted 2026-12-07

**Source:** all docs. This is the code-structure half of every standard above.

**Rule:**
- Each standard is implemented once, as a building block with the behaviour built in. Call sites configure it; they never re-implement it.
- Building blocks are portal-agnostic and work the same in the DJ portal (`app/dj`), the couple's planning portal (`app/plan`) and the guest pages (`app/event`, `app/play`, `app/requests`, `app/find`, `app/recap`).

**Layering (dependencies point downwards only):**
```
app/<portal>/…           screens: data, copy, server actions
components/patterns/     building blocks: standards built in (new)
components/ui/           raw primitives (shadcn on @base-ui/react)
```

**Initial building blocks:**

| Building block | Implements |
|---|---|
| `ClearableInput` | S1 |
| `FallbackStep` (`Manual →` / `← Search` / `Add`) | S2 |
| `BoundedList` (height cap, edge fade, controls slot outside the scroll) | S3, S13 |
| `RowEditor` (sheet ↔ panel, URL replace, `CloseWatcher`, dirty guard) | S4, S5, S7, S8 |
| `ConfirmDestructive` (consequence and count required props) | S14 |
| `useTier()` (mount-safe `matchMedia` on the S10 tiers) | S8, S10 |
| `SectionNav` (grouped sidebar ↔ drawer) | S6, S11 |

**Rules:**
- Required props encode the standard. For example `ConfirmDestructive` won't render without a `consequence`.
- Portal differences come through props or tokens (density, copy), never forks. A guest-portal variant that needs a fork is a signal to revisit the standard.
- **Enforcement:** an ESLint `no-restricted-imports` rule stops `app/**` importing the primitives that have a pattern wrapper (`@/components/ui/alert-dialog` today, `drawer` once it's added) directly. The architecture is checked by the linter, not by review.
- Each building block carries its standard's tests (component tests plus the device checks in [device-qa-checklist](device-qa-checklist.md)).

---

## S13. Overflow is always visible — Adopted 2026-12-07

**Source:** S3 (lists), S6 (tab strip, drawer), 03 (rails)

**Rule:** any region that scrolls or clips (bounded lists, horizontal strips, drawers, panels) shows an edge cue (a fade or shadow) on each side where content continues. The cue disappears at the end. Never rely on the scrollbar; mobile browsers hide it.

---

## S14. Destructive confirmations state the consequence — Adopted 2026-12-07

**Source:** 02 (delete table), S4

**Rule:**
- A destructive action confirms in a modal.
- The modal names the object and the side effects with counts: "Delete Table 4? 8 guests will be unassigned."
- When the count is zero, say so explicitly ("No guests are seated here"). The modal must never read as boilerplate, or users learn to click through it.
- The confirm button repeats the verb ("Delete table"), never "OK", and uses the destructive token.
- Cancel is the default focus.

---

## S15. One state-labelled primary action for a sequence — Adopted 2026-12-08

**Source:** [04-trivia-host-controls](04-trivia-host-controls.md)

**Rule:**
- A screen that walks through a sequence has **one** primary button, labelled with what it will do next ("Reveal answer", "Next question"), never with the current state.
- It stays in a fixed place: sticky at the bottom on Phone, inline from `lg` up.
- Leaving the sequence (back, skip, jump) uses separate secondary controls. They look weaker, are labelled for what they do, and never occupy the primary's slot.
- Non-destructive navigation doesn't need a confirmation modal. Separation and labelling are the guard.

---

## S16. Live status never relies on colour alone — Adopted 2026-12-08

**Source:** [04-trivia-host-controls](04-trivia-host-controls.md). Promotes the triage pattern "never use colour alone for status".

**Rule:** live status (correct or incorrect, answered, on air) pairs a semantic colour token with an icon or text and carries an accessible name ("Table 3, correct"). It must read on a projector and to colour-blind users.

---

## S17. Search filters as you type — Adopted 2026-12-08

**Source:** [02-guests-pane](02-guests-pane.md), D3; [05-mobile-table-filter](05-mobile-table-filter.md)

**Rule:**
- An admin list filter matches case- and accent-insensitively on substrings and has no submit button.
- It uses an S1 clear, and offers "Add "{q}"" when nothing matches.
- It composes with other active filters using AND. Counts and empty states describe the combination.
- Doesn't apply to searches against external, rate-limited services (the guest song request search).

---

## Candidate standards (not yet decided)

- **Never drop input silently.** A rejected entry (duplicate, over a limit) says why. From 01, D3: `SongListInput` drops duplicates silently today.
- **Pending-items inbox.** Appears only when non-empty, puts a dot on the nav item, and hovering an item highlights its target. From 03, D.
- **Show the effect where it lands.** Applying a change visibly updates the target row. Merge with the triage pattern "data must not disappear on a state change".
- **No unlabelled icon-only controls**, except the universal clear (`⊗`) and close (`✕`). From S2 and S6.
- **Empty states point to the fix.** For example, Trivia with no tables links to Guests → Tables. From 02, D5.
- **List headers summarise state.** For example "142 · 9 unassigned", or "8 guests" on a table. From 02.
