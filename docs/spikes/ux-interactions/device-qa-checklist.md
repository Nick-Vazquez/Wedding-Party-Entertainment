# Device QA checklist

Behaviour that only shows on real devices or simulators. Unit, component and e2e tests (desktop Chromium) can't catch these. Run the relevant sections before merging any change to a building block (S12) or to a screen that adopts one.

**Devices:** at minimum, an iPhone (Safari) and an Android phone (Chrome). Add an iPad in portrait and landscape for tier checks (S10).

Record a run as: date, device and OS, browser version, the sections run, and any failures with the item number.

---

## A. Bottom sheet (`RowEditor`, S5)

- [ ] **A1** iOS: focus an input near the bottom of the sheet. The keyboard opens and the sheet lifts above it. The focused input stays visible.
- [ ] **A2** iOS: rotate with the keyboard open. The sheet resizes and the focused input stays visible.
- [ ] **A3** Swiping the sheet down dismisses it. Swiping while scrolling content inside the sheet scrolls the content first, then dismisses from the top.
- [ ] **A4** A dirty editor: dismissing by swipe or close asks before discarding.
- [ ] **A5** The page behind the sheet doesn't scroll while the sheet is open (no scroll bleed on iOS).
- [ ] **A6** VoiceOver and TalkBack: focus moves into the sheet on open and returns to the opening row on close.

## B. Back behaviour (S7)

- [ ] **B1** Android Chrome: with a sheet open, the system back gesture closes the sheet and stays on the page.
- [ ] **B2** Android: switch between several rows, close the editor, then press back once. It leaves the section (no per-row history entries).
- [ ] **B3** iOS Safari: edge swipe with a dirty editor open. The unsaved-changes warning appears (or, if Safari suppresses it, record the result here).
- [ ] **B4** Reload with `?guest=<id>` in the URL. The editor reopens on that row.

## C. Inputs (S1, S2)

- [ ] **C1** Tapping the inline clear (`⊗`) keeps the keyboard open and focus in the field.
- [ ] **C2** On a save-on-blur field (song note), clear does not save the old value first.
- [ ] **C3** The return key label reads "next" on fields that advance and "done" on the field that commits (iOS and Android keyboards).
- [ ] **C4** The clear button's hit area is at least 44px. Test with a thumb, not a stylus.

## D. Scrolling and overflow (S3, S13)

- [ ] **D1** With the guest list scrolled to its end, continuing to swipe scrolls the page (no scroll trap).
- [ ] **D2** With the search keyboard open, the bounded list still fits in the visible area (`dvh` respected).
- [ ] **D3** Edge fades appear where content continues and disappear at the ends: list, nav drawer, any horizontal strip.

## E. Layout tiers (S8, S10, S11)

- [ ] **E1** iPad portrait shows the Phone tier (sheet, drawer nav). Landscape shows Desktop (overlay panel, icon sidebar).
- [ ] **E2** Loading a desktop page: no visible flash from the phone layout beyond one frame. If there is one, confirm only the tree-dependent region swaps.
- [ ] **E3** Resizing across 1024px and 1280px with an editor open keeps the open row and any unsaved input.

## F. Navigation (S6)

- [ ] **F1** Phone: the header trigger shows the current section. The drawer opens with the current phase group first. Choosing an item navigates and closes the drawer.
- [ ] **F2** Opening the event before its date lands on Planning; on the night it lands on Live. A deep link to `/guests` opens Guests in both cases.

## G. Destructive confirmations (S14)

- [ ] **G1** The confirmation modal states the count, including the zero case. Cancel has initial focus. The destructive button names the verb.
