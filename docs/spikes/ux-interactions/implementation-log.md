# UX interactions: implementation log

Branch `worktree-ux-interactions`, started 2026-12-07. Implements docs 01–03 and standards S1–S14 in one worktree.

## Scope

| Wave | Work | Source |
|---|---|---|
| 0 | `components/patterns/` building blocks, the drawer primitive, the ESLint layering rule, and the natural-sort comparator | S12, triage 03 |
| 1A | Song entry: `FallbackStep`, `SongPicker` rewrite, S1 clear on the request pane and Live track search | 01 |
| 1B | Guests pane: tables and seating publish move in, table rename and delete, search, bounded list, row editor | 02 |
| 1C | DJ shell: grouped section nav, phase-based default tab, Settings renamed Details, D6 relocations except tables and seating (1B owns those) | 03 |

Out of scope for this branch: the Planning workspace (03 option D, sub-tabs and changes rail), triage 01 (questionnaire answers, folds into the Planning workspace), triage 02 and 04 (trivia host controls, which have no design doc yet), and the mobile table filter (02 follow-up).

## Decisions

Decisions the user made are marked **(user)**. The rest were made during implementation and are open to review.

### D-1. Artist stays required (user, 2026-12-07)

Doc 01, D3 resolved as **option C**: `songRefSchema.artist` stays `min(1)` and `sameSong` is unchanged. The UI still uses the progressive reveal (S2), but `Add` stays disabled until the artist has a value. Because of that:
- The artist field is labelled **Artist**, not "Artist (optional)".
- A disabled `Add` button needs a visible reason. A hint under the field reads "Add the artist to save a song that isn't in the catalog" while the artist is empty.
- D1 (labelled arrows `Manual →` / `← Search`) and D4 (a typed artist refines the catalog search) are adopted as the doc recommends.
- S1 and S2 are promoted to Adopted.

### D-2. One worktree, sequential waves (user, 2026-12-07)

The work lands as one branch. Waves run in order (0, 1A, 1B, 1C) rather than in parallel worktrees. 1B and 1C both edit the Settings page, so ordering them also avoids a merge.

### D-3. Building-block behaviour is tested as pure logic

The repo has no DOM test environment: vitest runs with `environment: 'node'`, and there's no jsdom or Testing Library. Adding one means new dev dependencies and a second test environment, so it's left as a separate decision. For now:
- Every building block keeps its behaviour (state transitions, filtering, tier resolution) in a pure module next to it, tested in node. Examples: the song-entry step reducer, the guest filter, `naturalCompare`, and the tier-from-width mapping.
- Rendering and wiring are covered by the existing Playwright e2e suite where flows change.
- **Flag:** the component tests the docs list (RowEditor breakpoint switch, the SongPicker focus moves) are not written. Revisit if a DOM environment is added.

### D-4. Baseline lint errors are not in scope

`main` has 12 lint errors (QuestionForm, GuestGate, app/page, DisplayClient, e2e fixtures). This branch must not add any. It doesn't fix the existing ones unless it touches those lines anyway.

### D-5. `ConfirmDestructive` takes a callback or a server action

Props are a union: `onConfirm` (client callback, awaited, dialog closes on success) or `formAction` plus `fields` (hidden inputs). The form mode reuses `ActionForm`, so an `{ error }` result shows inside the dialog, and the dialog closes on success. That covers both existing uses: trivia question delete (client callback) and guest remove (server action in a server component). `consequence` renders in a `<div>`, so it can hold more than one paragraph. The pattern depends on `components/ActionForm`, a shared component that sits beside `ui`, not in `app`.

### D-6. `ClearableInput` styles the input; the wrapper has its own prop

`className` goes to the `<input>`, so it drops in where `Input` was. Layout classes for the parent's flex or grid (`flex-1`, `basis-48`) go in `containerClassName`. Height is `h-11` below `lg` and `h-8` from `lg` up, matching the existing inputs on desktop. The clear button stays in the tab order.

### D-7. `RowEditor` docks through context, and switching tiers remounts it

`RowEditorLayout` provides a "docked" context only at the wide tier. `RowEditor` renders inline when docked, and otherwise portals a sheet (phone) or an overlay panel (desktop). A `RowEditor` used at wide outside a layout falls back to the overlay panel. The layout's tree shape doesn't change when `editorOpen` changes, so the list keeps its state.
- Crossing a tier (for example rotating a tablet) remounts the editor's children. Drafts that must survive that belong in state above `RowEditor`, or in the URL.
- The desktop panel is a non-modal Base UI Dialog with `disablePointerDismissal`. The list stays usable, and clicking another row switches the panel instead of closing it.
- Every mode has a ✕ (`aria-label="Close"`). `onClose` can fire from several paths (✕, Escape, swipe, Android back), so it's guarded to fire once per open; callers should still make it idempotent.

### D-8. `CloseWatcher` is only added where Base UI doesn't add one

Base UI 1.9's `Drawer.Root` already creates a `CloseWatcher` on Android. `RowEditor` creates its own (`useCloseWatcher`) only for the panel and docked modes, so the sheet never has two. In the docked mode without `CloseWatcher` support, Escape inside the panel closes it. **For 1A:** a `CloseWatcher` turns any unhandled Escape on the page into a close request. `FallbackStep` must call `preventDefault()` on the Escape it handles, or Escape in the song field will also close an open editor.

### D-9. `useKeyboardInset` is built as specified, and Base UI has an alternative

`useKeyboardInset` computes `innerHeight - visualViewport.height - visualViewport.offsetTop`, applies it as the sheet's bottom margin, and scrolls the focused field into view. Base UI 1.9 also ships `Drawer.VirtualKeyboardProvider` (sets `--drawer-keyboard-inset` on `Drawer.Viewport`), which handles more WebKit edge cases. If device QA shows problems, swap the hook for the provider. Don't use both, or the sheet lifts twice.

### D-10. `useUrlSelection` uses `router.replace`, which costs a server round trip

As pinned, the setter calls `router.replace(…, { scroll: false })`. On dynamic routes (all of `app/dj`), each replace re-renders the page's server components, re-running its data fetches, every time a row opens or closes. In this Next version `window.history.replaceState` is integrated with the router, so `useSearchParams` still updates, with no server request. Switch if opening a row feels slow, unless the server needs the param. The app has partial prerendering on, so a component calling `useSearchParams` needs a `<Suspense>` boundary.

### D-11. Natural sort with a fixed locale, applied after the fetch

`naturalCompare` uses `Intl.Collator('en', { numeric: true, sensitivity: 'base' })`. The locale is fixed so the server and browser sort the same way. Labels starting with digits sort before labels starting with letters (`1, 2, 10, Head table, Table 3, Table 12`). `listTablesForEvent` drops `.order('label')` and sorts after the fetch. Every table list reads from it, and nothing re-sorts tables on the client. The leaderboard tie-break uses it too.

### D-12. `BoundedList` fades with a mask

The edge cues are a CSS `mask-image` gradient on the scroll container, not a coloured overlay, so they work on any background (card, page, popover). The scroll region is a focusable `role="region"` using the `aria-label` prop, so it can be scrolled from the keyboard.

### D-13. Gaps noticed, not fixed in Wave 0

- `QuestionForm`'s **Delete** button deletes the open question with no confirmation, which breaks S14. It doesn't import `alert-dialog`, so the migration didn't touch it.
- The ESLint rule covers `app/**` only. Shared components in `components/*` can still import the raw primitives.

### D-14. `useUrlSelection` writes with `history.replaceState` (orchestrator)

Supersedes the `router.replace` call in D-10. The setter now calls `window.history.replaceState(null, '', url)`. The Next 16 docs (`01-getting-started/04-linking-and-navigating.md`, "Native History API") state that `pushState` and `replaceState` are integrated into the router, so `useSearchParams` and `usePathname` update, and no server request is made. Opening or closing a row no longer re-renders the page's server components or re-runs their fetches.
- It still never pushes (S7), and still goes through `withParam`.
- The setter reads `window.location.search` at call time, not the rendered `searchParams`, so two setters called in the same tick (close the table editor, open a guest) don't overwrite each other.
- A param the server needs to read must not use this hook: the server never sees the change until the next navigation or refresh.

### D-15. `FallbackStep` is a hook plus a toggle, not a wrapper component

A component taking primary, fallback and commit slots would need render props for each field (ref, key handlers, `enterKeyHint`) and still leave layout to the caller. Instead:
- `useFallbackStep({ emptyFallback, required?, onCommit })` owns the state, keyboard and focus rules. It returns the state (`mode`, `primary`, `fallback`, `canCommit`, `missing`), actions (`setPrimary`, `setFallback`, `open`, `back`, `reset`, `commit`) and prop bundles: `primaryProps`, `fallbackFieldProps(key)`, `toggleProps`, `commitProps`. The caller spreads them onto its own inputs and `Add` button.
- `FallbackStepToggle` is the one-slot `Manual →` / `← Search` button (labels are props).
- The pure machine is `fallbackStepReducer.ts`, not `fallbackStep.ts`: next to `FallbackStep.tsx` the two names differ only in case, which breaks on macOS's case-insensitive filesystem (`tsc` TS1149).
- `missing` lists the required fallback fields that are still blank, so the caller can show the reason a disabled commit needs (S2).

### D-16. Keyboard and focus details in `useFallbackStep`

- Escape goes back from the primary input as well as the fallback fields, while in `manual`. It calls `preventDefault()` and `stopPropagation()` (D-8).
- Enter in a fallback field never submits an enclosing form (the planning questionnaire is a form). Enter during IME composition is ignored.
- The toggle and `Add` prevent default on `pointerdown`, so tapping them doesn't blur the field and close the phone keyboard.
- After a commit, focus returns to the primary input only if focus was already in the step. Tapping a result doesn't reopen the keyboard, which matters for single-song inputs (`MomentSongInput`).
- Clearing the title while in `manual` stays in `manual`. `Add` disables because the title is required.

### D-17. Toggle and `Add` follow D-6's heights

Both are `h-11` (44px) below `lg` and `h-8` from `lg` up, so they line up with `ClearableInput`. Result rows are `min-h-11` at every width.

### D-18. Small calls in the S1 rollout and the duplicate fix

- `SongListInput` shows "Already on this list", the exact wording `SongsSection` uses on a 409. The message clears on the next successful pick or a removal.
- Clearing the guest request search also clears the "Couldn't search" error, not just the results.
- `SongPicker` still shows the previous results while a new query is debouncing, as before. The query now includes the artist (D4) through `components/songSearchQuery.ts`.
- **Flag (D-3):** the focus moves (Enter in the title focuses the artist, `← Search` focuses the title) are covered only by the e2e specs (`planning-songs`, `questionnaire`), not component tests.

### D-19. Table rename and delete need no migration

Checked before writing one:
- RLS: `"dj manages own tables"` (0001) is `for all` with a `using` clause, so it already covers `update` and `delete`, and doubles as the `with check` (a DJ can't move a table into another DJ's event). `authenticated` has `update, delete` on `tables` (0034).
- `guests.table_id` is already `on delete set null` (0007), so deleting a table unassigns its guests in the same statement. No explicit update is needed.
- Foreign key actions run without RLS, so the cascade and set-null work for the DJ's session.
- `renameTable` and `deleteTable` also filter on `event_id` as a guard; RLS stays the real check.
- **Numbering note:** the shared local database already has `0056_spotify_token_scope` and `0057_song_request_insert_pending` applied from another branch. The next migration on this branch should be numbered `0058` or later to avoid a version clash.

### D-20. What deleting a table removes, and how the dialog says so

| References `tables` | On delete | Effect |
|---|---|---|
| `guests.table_id` | set null | Seated guests become unassigned. |
| `answer_votes.table_id` (0028) | cascade | The table's trivia answers are deleted, in every session. It drops out of scores, the leaderboard and the recap. |
| `request_votes.table_id` | none | The column was dropped in 0020. |
| Guest devices' manual table pick | none | Stored on the device; `effectiveTable` ignores unknown ids. |

The S14 dialog states both: "8 guests will be unassigned." (or "No guests are seated here.") and, when there are any, "N trivia answers given at this table will be deleted too, and it drops out of scores and the recap." The trivia count is an exact head count (`countVotesForTable`), read by a server action when the table editor opens rather than on every page load. While it loads, the dialog says it's checking. If the read fails, it says answers would be deleted without a number.

### D-21. Search and table filter are client state, not URL

S7 allows either. They stay in React state:
- A `replace` per keystroke would be noise in the URL, and nobody shares "my search".
- The state survives `refresh()` after a save, because the client component stays mounted.
- The open row stays in the URL (`?guest=` / `?table=`, D-14).

The phone tier ignores a table filter picked at a wider tier (decision 6: no phone filter yet), so rotating a tablet never hides guests behind a control that isn't shown. A filter on a deleted table falls back to "All guests".

**Deviation:** the rail and the desktop select have an **Unassigned** entry next to "All guests". The heading already counts unassigned guests, and this makes that count actionable. Drop it if unwanted.

### D-22. Seating switch saves on flip, with its own action

- `setSeatingPublishedAction` on the Guests page patches only `seatingPublished`. `setGuestPagesAction` on Settings no longer sends it. `updateEventBranding` merges a partial patch, so neither save resets the other. The pre-event e2e checks this.
- It's a switch (`role="switch"` on a native checkbox, drawn with CSS), and it submits on change, with no Save button. There's no Switch primitive in `components/ui`. If one is added, swap it in.
- The Settings "Guest pages" card links to Guests ("Publish seating from Guests"), so the move is discoverable.

### D-23. Editor behaviour on the Guests pane

- One `RowEditor` serves both kinds. Opening a guest clears `?table=` and vice versa. Both writes read the live URL (D-14), so they don't clobber each other.
- The guest editor closes on a successful Save or Remove. The table editor stays open after a rename or floorplan upload, because there's more to do in it. It closes after a delete.
- The last opened row's content is kept while the sheet or panel animates closed, so it doesn't blank mid-animation.
- `dirty` is set by any change in the editor's forms (S7 `beforeunload`). It's reset whenever another row opens or the editor closes.
- The Remove dialog keeps its existing consequence text.
- Delete titles use `tableDisplayName`: a bare-number label reads "Delete Table 4?", and others stand alone ("Delete Head table?").

### D-24. Guests layout inside the current `max-w-5xl` shell

- Below `xl` the layout is stacked, as on phone. At `xl` it's a CSS grid: `[280px rail | RowEditorLayout(list, 380px editor)]`. The server renders the phone tree (S8). The rail vs. card swap and the desktop select switch on `useTier()` after mount.
- Inside today's 1024px shell, a docked editor leaves the guest list about 290px wide at `xl`. That's usable but tight. Wave 1C's wider shell fixes it. Container queries were considered, but the S10 tiers are viewport-based and `RowEditor` already follows `useTier()`, so the layout follows the same tiers.
- Lists: the guest list uses `BoundedList` at `60dvh`. The tables list uses `40dvh` in the card and `50dvh` in the rail, so a 25-table wedding doesn't push the guest list off screen.

### D-25. e2e can run against a server on a port other than 3000

GoTrue only redirects to allow-listed URLs (`config.jsonc`: port 3000), so the magic link landed on `:3000` when the suite ran against `next start -p 3107`. When `PLAYWRIGHT_BASE_URL` is set, `waitForMagicLink` follows the verify link itself and returns `{base}/auth/callback?code=…`. The browser still holds the PKCE verifier cookie. Without the env var, nothing changes.

### D-26. Trivia's no-tables empty state is new

There was no empty state to relink: the Trivia tab never checked for tables. It now shows "Trivia is scored per table, and this event has no tables yet." with a link, "Add tables in Guests", to `/dj/{eventId}/guests`.

### D-27. Flags from Wave 1B

- **D-3 still applies:** the search filter, counts and copy are unit-tested (`lib/domain/guestList.test.ts`). Rendering, the tier switch and the editor wiring are covered only by `e2e/dj-guests.spec.ts` (wide, desktop and phone viewports).
- The mobile table filter is still a follow-up (decision 6).
- The table rows' floorplan thumbnail is decorative (`alt=""`); the editor's full image carries the alt text.

### D-28. Entry redirect by phase, with Export after the end (orchestrator)

`/dj/[eventId]` redirects to Planning before the event, Live on the night, and **Export once the event has ended**, because the recap lives there now. Doc 03 only specified the first two. The phase comes from `currentPhase` (`lib/guestPhase`), so the DJ's phase override counts. Deep links never redirect: `/dj/[eventId]/guests` opens Guests in any phase.

### D-29. `settings` is renamed `details`, and the old URL redirects (orchestrator)

The route segment is now `details`. `next.config.ts` `redirects()` sends `/dj/:eventId/settings` and `/dj/:eventId/settings/:path*` to `details` with a 308, before rendering, so bookmarks keep working. Internal links (the disabled-app redirects on Trivia and Song Requests) and the e2e specs use `/details`.

### D-30. Shell width: sidebar plus a 1536px content area (orchestrator)

The global `max-w-5xl` is gone. The shell is `max-w-screen-2xl` (1536px) with `p-4`, holding the sidebar and the content column. Form pages cap their own content: Details, Export and Song Requests use `max-w-3xl`. Workspaces (Guests, Planning, Live, Trivia) use the full content width. Phone keeps the single column.

### D-31. Requester names: one choice over the two existing booleans

No migration. `lib/domain/requester.ts` maps the merged control onto the stored branding flags:

| Choice | `showRequesterNames` | `preEventRequesterNames` | Guests see names |
|---|---|---|---|
| Never | false | false | never |
| During event | true | false | live phase and the recap |
| Always | true | true | before the event too |
| *(legacy)* | false | true | read as **Never** |

- The old separate toggles allowed "before the event only". It reads as Never, the private choice. `showsRequesterNames` goes through the same mapping, so guest pages do what the control shows. For an event that had that combination, pre-event pages stop showing names; nothing else changes, because the live phase, the recap and the display already read `showRequesterNames`, which was false.
- The control is a radio group on the Song Requests tab (card "Requester names", button "Save names setting"). Its action writes both flags in one `updateEventBranding` patch, so it can't reset other branding fields.
- `requesterNamesMode`, `requesterNamesPatch` and `parseRequesterNamesMode` are unit-tested, including the round trip and the legacy combination.

### D-32. `SectionNav` is a nav shell; icons are chosen on the client

- **API:** `SectionNav({ groups, currentGroup?, header?, label?, children })`. `groups` is `{ label, items: { key, label, href, icon: LucideIcon, standaloneLabel?, dot? }[] }[]`. The active item comes from `usePathname()`: the longest `href` that is a prefix of the path on a segment boundary. It wraps the page, because the phone trigger sits under the header and the sidebar sits beside the whole column.
- **Tiers are CSS only.** The sidebar is `hidden lg:flex`, labels are `sr-only xl:not-sr-only`, and the trigger is `lg:hidden`, so the server HTML is right at every width (S8) and nothing flashes. `useTier()` only switches the rail's tooltips on at the desktop tier.
- **Icons are components**, which can't be passed from the server layout to a client component, so `app/dj/[eventId]/(tabs)/DjSectionNav.tsx` (client) builds the groups. The server layout passes data: enabled apps, the Planning dot and the phase.
- **Desktop rail:** each link has `aria-label` (with "(has updates)" when it has a dot) and a Base UI tooltip on the right. `components/ui/tooltip.tsx` is new, a thin shadcn-style wrapper.
- **Phone drawer:** the trigger reads the current section's standalone label ("Event details") plus a chevron, and carries a dot when another section has one. The drawer slides from the left (`swipeDirection="left"`). The current phase's group is first. That group and the current section's group start expanded, and the others are collapsible buttons (`aria-expanded`). A folded group with a dot shows it on its heading. Picking an item navigates and closes. The list is a `BoundedList`, so it gets S13 edge cues if it scrolls.
- `components/ui/drawer.tsx` gained a `side` prop (`bottom` default, or `left`) on `DrawerViewport`, `DrawerPopup` and `DrawerContent`. `RowEditor` is unchanged.
- The pure part (`activeSectionKey`, `groupsWithFirst`) is `sectionNavModel.ts`, not `sectionNav.ts`, for the same macOS casing reason as D-15.
- The Planning dot keeps `data-testid="planning-dot"`. The drawer renders its own copy only while open.

### D-33. Where the relocated cards landed

- **Live:** "Display rotation" (renamed from "Display") and "Spotify queue" sit in an `aside` beside the live controls at `xl`, and below them otherwise. `LivePanel`'s root is no longer a `<main>`; the page owns it.
- **Export:** the Recap card (and its `CopyButton`) comes first, above the "coming soon" card.
- **Details:** Event details, Join code, Apps, Guest pages, DJ footer and QR code (with the QR and header logos). The Guest pages card is now just the phase override, plus S9 links to where things moved: seating (Guests), requester names (Song Requests, only when enabled), display rotation and the Spotify queue (Live), and recap privacy (Export). The requester-names card links back to Event details for the phase.
- Each moved card is a server component with its own inline server action, next to the UI it serves. The moved actions now call `requireDjOwnedEvent` first, as `RecapCard` already did. Saving the phase override revalidates the layout, because the phone drawer orders by phase.

### D-34. Deviation: Song Requests is capped at reading width

D-30 lists Song Requests as a full-width page. Today it's one link and the names form, so it uses `max-w-3xl` like the other form pages. Lift the cap when it gets a real list.

### D-35. Flags from Wave 1C

- **D-3 still applies:** `SectionNav`'s rendering, tooltips and drawer are covered by `e2e/dj-shell.spec.ts` (wide, desktop at 1100px, and phone at 390px), not component tests.
- **Guests at 1280:** with the labelled sidebar, a docked editor leaves the guest list about 320px wide. That's better than D-24's 290px, and comfortable at 1440 (about 480px). The rail and editor widths weren't changed.
- **"Event details" as a page title:** the tabs have no per-page heading, so the phone trigger is the only place the standalone label appears. If tabs get page headings, use `standaloneLabel`.
- `e2e/all-night-display.spec.ts` now finds the announcement field by role: "Announcement seconds" sits on the same page and matched `getByLabel('Announcement')`.
- Out of scope, as planned: the Planning workspace (03 option D, sub-tabs and the changes rail).

### D-36. Trivia `QuestionForm` delete now confirms (closes D-13)

The editor's **Delete** button deleted the open question straight away, which broke S14. It now uses `ConfirmDestructive` with the same consequence text as the delete on the list row (answers are deleted, and the question stops counting toward scores).

### D-37. Guests pane: switching rows asks before discarding unsaved edits

Found in review. This refines D-23.
- **Before:** opening another row while the editor was dirty reset `dirty` and remounted the editor body. The draft was lost silently, and it was easy to hit at desktop and wide, where the list stays clickable beside the editor. Separately, a successful rename never cleared `dirty`, so leaving afterwards raised a false "unsaved changes" prompt.
- **Now:** switching to a different row while dirty asks "Discard unsaved changes?" first (a native `confirm`, consistent with the S7 `beforeunload` guard). A successful rename clears `dirty`.
- Closing with ✕ or Escape still discards without asking. Closing is a deliberate exit, while tapping a neighbouring row isn't.

## Wave 2

The goal covers every work item in this folder, so this branch also builds the Planning workspace (03, option D, plus triage 01), the trivia host controls (triage 02 and 04) and the phone table filter (02, decision 6).

### D-38. Trivia host controls designed from the triage docs

Triage 02 and 04 had diagnoses but no interaction design, so [04-trivia-host-controls](04-trivia-host-controls.md) was written for them:
- One state-labelled primary button (S15).
- Previous, Skip and a question list for deliberate navigation, with no confirmation modal because they're reversible.
- Going to a revealed question lands view-only, and the vote RPC also rejects votes on revealed questions.
- Answered-table avatars with a ✓ or ✗ badge (S16), built by one domain helper shared with the display snapshot.

### D-39. Phone table filter is a chip row

[05-mobile-table-filter](05-mobile-table-filter.md) picks a horizontal chip row over a filter sheet or the native select: one tap, and the state is always visible. The filter is shared across tiers, which replaces D-21's "ignored on phone". The "search filters as you type" candidate is adopted as S17, with AND composition. Guest song request search stays submit-to-search because it hits an external, rate-limited catalog.

### D-40. Planning sub-tabs are route segments under a shared layout (Wave 2A)

- The sub-tabs are `/planning/run-of-show`, `/planning/questionnaire` and `/planning/songs`. S7 navigation state: plain `<Link>`s, one history entry per tab, Back walks them.
- `/planning` goes to Run of show through a `next.config.ts` redirect (307), not a page-level `redirect()`. A page redirect would render the Planning layout (and its changes query) first. The phase entry redirect now lands on `/planning/run-of-show` directly. `SectionNav`'s Planning item keeps `href=/planning`, so the longest-prefix match marks it on every sub-tab.
- `components/patterns/SubTabs` renders the strip: `aria-current` by longest prefix (`activeSectionKey`), 44px targets below `lg`, and a horizontal S13 fade when it scrolls. A tab gets a dot when a pending change lands there.
- `planning/layout.tsx` loads the pending changes and wraps the tabs in the highlight and changes providers, so the inbox and its highlights survive switching tabs. Sub-tab navigation doesn't re-render the layout; `router.refresh()` after apply or dismiss refreshes both.
- **Cost:** on a full load the layout and the page both read the run of show and songs (and the questionnaire). They aren't deduplicated with React `cache`, because the page queries already differ in shape. Revisit if Planning feels slow.
- `/dj/[eventId]/run-of-show/print` is unchanged. It's a standalone print route outside `(tabs)`, linked from the Run of show tab.

### D-41. Row editors in Planning

- Run-of-show items open in `RowEditor` as `?item=<id>`, questions as `?question=<id>` (`useUrlSelection`, replaced, never pushed). The collapsed rows are read-only with a `›` (S4). dnd-kit reordering stays on the list.
- Both editors autosave on blur, so **dirty means a write is in flight** (S7 `beforeunload`). Switching rows doesn't ask: opening or closing first blurs the focused field, so its value commits even when the close comes from Escape, a swipe or Android back. That also applies to an unapplied time edit: it commits with the "shift the items after" choice as it stands, as a blur always did.
- Question **Up**, **Down** and **Delete** moved from every row into the editor footer (S4). Deleting a question the couple answered confirms with `ConfirmDestructive` (S14), replacing the inline alert. An unanswered question still deletes straight away, as before.
- Deleting a run-of-show item now confirms (S14). For an item with a moment key the consequence adds that questionnaire answers for it have nowhere to land.
- Songs follow the S5 exception: the note is one short inline field, so there's no row editor, and Remove stays on the row.

### D-42. Triage 01: questionnaire rows show the couple's answer

- `formatAnswer` (`lib/domain/answerFormat.ts`) replaces `ChangesPanel`'s private `summarize`. It covers all five answer shapes and returns `''` for no answer, so each caller picks its own empty copy ("Nothing" in the change diff).
- Rows show the couple's **saved** answers (`answers`, not `applied_answers`), so an answer stays visible after it's applied. Muted, clamped to two lines.
- **Empty copy:** a required question with no answer says "No answer yet"; an optional one shows nothing, so the list doesn't fill with noise before the couple starts. Sections never show an answer.
- `answeredIds` is gone; delete and replace warnings derive from `answers`. `parseAnswers` builds a null-prototype object, which Client Component props refuse, so the page spreads it into a plain one.

### D-43. The changes rail and its smaller forms

- **Layout:** `RowEditorLayout` gained an `aside` prop: a wide-only rail in the editor's 380px column, shown only while no editor is open (decision 5). Callers pass `null` when there's nothing to show and the column goes away. Below wide the caller renders the smaller form itself.
- **Targets:** `changeTarget` (`lib/domain/planningTargets.ts`) maps a change's planned actions to a sub-tab and a row key: a moment's item, the couple details, a song list, or else the question itself (seen-only and unplaceable changes). Rows tag themselves through `useTargetHighlight(key)`.
- **Highlight:** `components/patterns/TargetHighlight` is the generic half of the "Pending-items inbox" and "Show the effect where it lands" candidates. Hovering or focusing a change highlights its row; keyboard focus also scrolls it into view. After apply, the rows the applied changes wrote to flash for 2.5s and scroll into view.
- **Other sub-tabs:** a change that lands elsewhere shows "Go to {tab}" instead of switching tabs on hover. Switching on hover would navigate under the pointer and add a history entry for every change scanned. "Go to" is a normal link, and the target flashes once the tab renders.
- **Below wide:** a banner ("2 changes from the couple · Review") under the sub-tabs opens the same list in a `RowEditor` used standalone: bottom sheet on phone, overlay panel at desktop. No new drawer wrapper was needed. Each change there also has "Show", which closes the sheet and flashes the row. The sheet's open state is local, not URL: it's a review surface, not a row. It closes itself when the last change is handled.

### D-44. Dismiss is new

The brief listed Dismiss as an existing action; only Apply existed. `POST /api/dj/[eventId]/questionnaire/dismiss` records the couple's current answer as reviewed (`applied_answers`) without touching the run of show or song lists. It uses the same fingerprint guard and error contract as apply, and `recordSeen` (pure, tested) now builds the new reviewed set for both. No migration. It lets the DJ clear an unplaceable change, or one they handled by hand.

### D-45. Flags from Wave 2A

- **D-3 still applies:** `SubTabs`, `TargetHighlight` and the `aside` slot have no component tests. They're covered by `e2e/planning-workspace.spec.ts` (wide and phone).
- At wide, an open editor hides the rail, so the only sign of pending changes is the sub-tab and section dots until it closes. That's decision 5 as written.
- At desktop the review panel and a row editor's panel are both right-edge overlays. Opening Review while an editor is open stacks them, with the review on top. Closing either works, but S5's "one right-edge surface" isn't enforced across the two.

### D-46. Trivia transitions are pure, and the server picks the step (Wave 2B)

`advanceSession` is gone. `lib/domain/session.ts` has `primaryAction` / `primaryStep` (D1 table, `finished` sticky per I1), `goTo` (D2 landing rule: a revealed question lands `revealed`, otherwise `running`; allowed from any state, including `finished`), `previousTargetId` (from `finished`, the last question) and `skipTargetId`, plus `primaryLabel` and `questionListStatuses`. Previous and Skip are expressed as a goto, so there are two write routes:
- `POST /api/sessions/[id]/advance` takes no body. It reads the session and its event's questions (with `revealed_at`) and applies `primaryStep`: start, reveal (also sets `questions.revealed_at`), next or finish. The event comes from the session row, not the client (the old route trusted `eventId` from the body).
- `POST /api/sessions/[id]/goto { questionId }` resolves the question against the session's own event (I5); anything else is a 400.
- Both update with a guard on the state they read (`status` and `current_question_id`). A zero-row update, from RLS or because a double tap or second tab moved the session first, is a 409. Missing session 404, bad input 400. Both return the new `{ status, currentQuestionId }`, which the page applies straight away, so a quick second tap doesn't hit the guard before the realtime update lands.
- `POST /reveal` stays for the e2e helpers (recap, your-night) and now shares `markRevealed`.

### D-47. 0059 (written as 0058, renumbered on merge): votes on a revealed question are refused (D3)

`cast_answer_vote` is copied from 0047 (its latest definition) with one added condition, `questions.revealed_at is null`. `create or replace` keeps the 0028 grants. Locally, `supabase migration up` refused because the shared DB has another branch's 0056–0057 in its history, so the SQL was applied with `docker exec … psql` against the local container. That means 0058 isn't recorded in `supabase_migrations.schema_migrations` there. The recap e2e voted on a revealed question after setting the session back to `running`; it now clears `revealed_at` first, because that vote is the point of D3.

### D-48. Host controls layout

- Header "Question N of M" (or "Trivia" before the start and once finished) with a status text and a non-colour cue: Not started, Live (dot), Answer revealed (check), Finished.
- The primary is `fixed` to the bottom on phone (48px, `env(safe-area-inset-bottom)` padding, page padding underneath so nothing hides behind it) and static from `lg`. While a request is in flight every control is disabled and the primary shows the participle.
- The question list follows S11 with existing blocks, no new wrapper: the `RowEditorLayout` `aside` rail at wide, and a standalone `RowEditor` (sheet on phone, overlay panel at desktop) opened by **Questions**, which is hidden at wide where the rail is always there. Picking a row closes the sheet once the move succeeds.
- Skip is disabled on the last question (there's nothing to skip to; finishing is the primary's job). Previous is disabled on the first question and before the start.

### D-49. Answered-table tally and avatar text

`answeredTally(tables, answers, questionId, correctChoiceIndex | null)` in `lib/domain/answeredTally.ts` feeds both the DJ page and the display snapshot. The snapshot passes the answer key only when `status = 'revealed'` (unit test with mocked data modules asserts no correctness while running). D4's avatar rule gets two refinements so numbered tables stay distinct: a leading "Table" word is dropped ("Table 12" → "12"), and a numeric word keeps all its digits ("Head 12" → "H12") instead of just its first character. The accessible name reads "Table 3, correct" / "…, incorrect" / "…, answered"; a bare-number label gets a "Table" prefix there.

### D-50. `--success` token

Added `--success` / `--success-foreground` beside `--destructive` and mapped to `bg-success` etc. There's no `.dark` theme in `globals.css` yet (the custom variant only keeps shadcn's `dark:` classes inert), so there's no dark value to add; add one when a dark theme lands.

### D-51. Flags from Wave 2B

- **Display after going back:** landing on an already revealed question keeps its original `revealed_at`, so the display's 10-second "show the answer, then standings" window has long passed and the projector goes straight to standings. Showing the question again would need a session-level "entered at" timestamp, not a rewrite of `revealed_at`.
- The primary reveal is two writes (session, then question). If the second fails the session says `revealed` without `revealed_at`; the error surfaces and pressing Reveal again isn't possible (the primary now says Next). This is the pre-existing shape; an RPC would make it atomic.
- D-3 still applies: `SessionControl` and `AnswerTally` have no component tests; the e2e suite covers them.

### D-52. Phone table filter: `ChipRow` on a shared `ScrollStrip` (Wave 2C)

- `components/patterns/ScrollStrip` is the horizontal S13 strip: sideways scroll, no scrollbar, a mask fade on each edge where content continues. `SubTabs` now renders through it instead of its own copy. The fade itself moved to `fadeMask(axis, cues)` in `overflowCues.ts`, which `BoundedList` shares too.
- `components/patterns/ChipRow` is a single-select row of `aria-pressed` buttons in a labelled `group`: 44px tall, filled with `primary` when selected. A chip can take an `ariaLabel`, so a table chip reads "Table 4, 8 guests" instead of "Table 4 8".
- The selected chip is scrolled into view on change. The offset comes from `revealDelta` (pure, tested), applied with `scrollBy` on the strip, not `scrollIntoView`, so the page never scrolls vertically. It leaves 28px so the chip clears the edge fade. The first reveal (mount, e.g. after resizing from desktop) is instant, later ones smooth unless reduced motion is set.
- The row is rendered in the guest list's controls slot, outside the scroll area (S3), at the Phone tier only. Desktop keeps the select and Wide keeps the rail; the tier switch is `useTier()` as before (D-24), so the server renders the chip row (S8).

### D-53. One table filter for every tier; S17 copy is a pure helper

- **Replaces D-21's "ignored on phone".** The chip row, the select and the rail read and write the same React state, so resizing or rotating keeps the filter. `resolveTableFilter` keeps the fallback to All when the filtered table is deleted.
- `filterScope`, `filterSummary` and `emptyGuestsMessage` in `lib/domain/guestList.ts` produce the copy. The heading keeps the totals ("Guests (142 · 9 unassigned)"). Under it, a polite live line describes what is shown when anything narrows the list: "Showing 2 guests at Table 4 matching "ana"", "Showing 9 unassigned guests". The empty state names the same combination: "No guests at Table 4 match "ana"", "No unassigned guests match "ana"". Bare-number labels go through `tableDisplayName`, so "4" reads "Table 4".
- **Add shortcut with a table filter:** the add form's table select already defaulted to the active filter's table (it's keyed on it, Wave 1B). Now the chip row drives it too, so "Add "ana" as a guest" under a Table 4 filter adds Ana at Table 4. Under Unassigned or All it stays Unassigned.

### D-54. Planning: one right-edge surface at desktop (closes D-45's gap)

- `ChangesBanner` owns the Review panel's open state, so it also enforces S5. **Review** blurs the focused field, clears `?item=` and `?question=` with the existing `useUrlSelection` setters, then opens. Opening a row while Review is open closes Review: the banner watches the two params and closes on the change from no row to a row. Reacting only to that change matters, because right after Review clears the params a render can still see the old value.
- **No dirty confirm here.** Both Planning editors autosave on blur (D-41), so "dirty" means a write in flight, not a draft. Blurring first commits the field, the same as switching rows. D-37's confirm is for the Guests editors, which have unsaved drafts; they don't share a page with Review.
- The param names moved to `planning/rowParams.ts` so the sections and the banner share them. `ChangesBanner` now reads search params, so `PlanningShell` wraps it in `<Suspense>` (cache components).
- It applies at every tier. On phone both are modal sheets, so the case can't come up; at wide the banner and its panel are hidden and the rail already yields to the editor (D-43).

### D-55. Flags from Wave 2C

- D-3 still applies: `ChipRow` and `ScrollStrip` have no component tests. `revealDelta` and `fadeMask` are tested; the chip row is covered by `e2e/dj-guests.spec.ts` (phone, then resized to desktop).
- The "Unassigned" filter keeps Wave 1B's semantics (`tableId` null), while the unassigned *count* also includes guests pointing at an unknown table. They only differ for dangling ids, which deletes don't leave behind (D-19).
- The live summary line under the heading is always mounted (an empty live region is needed for announcements), so the header has a 4px gap even when it's empty.


## Merge with main (2026-12-08)

### D-56. Merging main: migration renumber and the Song Requests tab

- **Migration renumbered.** `main` added `0058_planning_venue_contact_notes.sql` (#12), so this branch's vote migration is now `0059_vote_rejects_revealed_question.sql`. Its content is unchanged. Locally it was applied by hand under the old number (D-47), so record or reapply it after pulling main's 0058.
- **Song Requests tab.** `main` (#9) moved request management onto this tab (`QueueControl`) and deleted `/dj/[eventId]/requests`. The tab now shows the queue first, then the Requester names card from D-31. The tab is a full workspace now, not just a link, so the `max-w-3xl` cap from D-34 is dropped and it uses full content width, as D-30 says for list pages.
- **Questionnaire apply.** `lib/db/questionnaireApply.ts` keeps both sides: main's contact-fill validation (`isValidPhone`, `InvalidInputError`) and this branch's `recordSeen` and dismiss.

### D-57. The Planning changes banner keeps Review next to its text

CI found this. At the desktop tier (1024–1279), the changes banner justified **Review** to the far right, and the row editor's overlay panel (380px from the right edge) covered it. So the S5 swap from an open row editor to Review couldn't be clicked. It passed locally only because the font metrics differ. The banner now puts Review straight after its text (`3 changes from the couple · Review`, the form doc 03 sketched), and the S5 e2e checks that Review sits clear of the panel. Separately, main's do-not-play focus test now re-dispatches `focus` until the queue's listener is hydrated. That was a race, not a product bug.
