# B1 Run of show Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A DJ builds a wedding run of show from a template in the Planning tab and prints a DJ sheet and a vendor sheet.

**Architecture:** One `run_of_show_items` row per moment, with flexible fields in zod-checked jsonb. Header data (couple, venue, hard stop) lives in `events.planning`. Timing logic is pure in `lib/domain/runOfShow.ts`. The editor is a client component that autosaves through DJ API routes. Print is a print-CSS route; the browser's Save as PDF does the rest.

**Tech Stack:** Next 16 App Router, Supabase, zod 4, `@dnd-kit/sortable`, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-06-b1-run-of-show-design.md`. Requires the foundation plan (`SongRef`, `SongPicker`, `set_updated_at`, `planning_templates`, the Planning tab).

## Global Constraints

- All of the foundation plan's Global Constraints apply.
- `planned_minutes` range is 0–2879 (minutes after midnight on the event's day; ≥ 1440 is past midnight). `null` means TBD.
- Vendors are exactly `photo`, `video`, `catering`, `venue`, `coordinator`, `officiant`.
- `moment_key` is unique per event when not null.
- The vendor sheet never shows `song`, `song_note`, `script` or `dj_notes`.
- The print route never errors: an empty or unparseable run of show renders a page saying so.

## Review Focus

- **A run of show that crosses midnight** (last dance at 23:50, send-off at 00:10 stored as 1450): it must print as "12:10 AM", sort after 23:50, and shift correctly. Pinned in the `formatPlannedMinutes` and `shiftFollowing` tests.
- **Shifting an item past 2879 or below 0:** clamp it, and report the item as a conflict rather than writing an out-of-range value the check constraint rejects. Pinned by a `shiftFollowing` test.
- **Two quick edits in a row** (a time change, then a title change before the first save returns): the second save must not overwrite the first with stale fields. Pinned by per-field PATCH bodies (only changed fields sent), checked by the editor e2e.
- **An event with no `starts_at` or timezone:** the editor and print still work, with clock times only and no date in the header. Pinned by a print e2e case on an event seeded without a start.
- **Applying a template to a run of show that already has items:** asks to replace, and replacing deletes the old items in the same request. Pinned by an `applyTemplate` route test in the e2e.

---

### Task 1: Data model and parsing

**Files:**
- Create: `supabase/migrations/0054_run_of_show.sql`
- Create: `lib/domain/runOfShow.ts` (types and parsing; timing comes in Task 2)
- Create: `lib/domain/planning.ts`
- Test: `lib/domain/runOfShow.test.ts`, `lib/domain/planning.test.ts`

**Interfaces:**
- Consumes: `SongRef`, `parseSongRef`, `public.set_updated_at()`.
- Produces (SQL):
  - `run_of_show_items(id uuid pk default gen_random_uuid(), event_id uuid fk cascade, position int not null, title text not null check (char_length(title) between 1 and 120), moment_key text, planned_minutes int check (planned_minutes between 0 and 2879), duration_minutes int check (duration_minutes >= 0), pinned boolean not null default false, song jsonb, song_note text, people jsonb not null default '[]', script text, cue text, vendors text[] not null default '{}', vendor_notes text, dj_notes text, created_at, updated_at)`
  - `unique (event_id, position) deferrable initially deferred`
  - Partial unique index `(event_id, moment_key) where moment_key is not null`
  - `updated_at` trigger
  - Owner-only RLS
  - `reorder_run_of_show(p_event_id uuid, p_ids uuid[])`, following 0012
  - `alter table events add column planning jsonb not null default '{}' check (jsonb_typeof(planning) = 'object')`
- Produces (TS):
  - `VENDORS` (const tuple), `type Vendor`
  - `type AnnouncedPerson = { name: string; phonetic: string; role: string; partner: string }` (only `name` required; the rest default to `''`)
  - `type RunOfShowItem = { id: string; position: number; title: string; momentKey: string | null; plannedMinutes: number | null; durationMinutes: number | null; pinned: boolean; song: SongRef | null; songNote: string | null; people: AnnouncedPerson[]; script: string | null; cue: string | null; vendors: Vendor[]; vendorNotes: string | null; djNotes: string | null; updatedAt: string }`
  - `parseRunOfShowRows(rows: unknown[]): RunOfShowItem[]`: sorted by position, drops invalid people and vendors, `song` through `parseSongRef`
  - `formatPlannedMinutes(m: number | null): string`: `null` gives `"TBD"`, `1090` gives `"6:10 PM"`, `1450` gives `"12:10 AM"`
  - `parsePlannedTime(input: "HH:MM", after: number | null): number`: a time earlier than `after` by more than 12 hours rolls past midnight (+1440)
  - `lib/domain/planning.ts`: `type Planning = { couple: { people: { name: string; phonetic: string }[]; introduction: string }; venueAndContacts: string; hardStop: number | null }`, `planningSchema`, `parsePlanning(raw: unknown): Planning` (never throws, each field `.catch`)

- [ ] **Step 1: Write failing tests:**
  - **Parsing:** a row with a bad vendor (`"dj"`) keeps the row and drops the vendor; a person without a name is dropped; garbage `song` becomes `null`.
  - **Formatting:** `formatPlannedMinutes` gives `0` → "12:00 AM", `1090` → "6:10 PM", `1450` → "12:10 AM", `null` → "TBD".
  - **Time input:** `parsePlannedTime("00:10", 1430)` = 1450.
  - **Planning:** `parsePlanning({ hardStop: "x", venueAndContacts: "Barn" })` keeps the venue and nulls the hard stop.
- [ ] **Step 2:** `npx vitest run lib/domain/runOfShow.test.ts lib/domain/planning.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Write the migration and the domain code.
- [ ] **Step 4:** `supabase db reset`, then rerun the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: run of show data model`.

### Task 2: Timing — shift and conflicts

**Files:**
- Modify: `lib/domain/runOfShow.ts`
- Test: `lib/domain/runOfShow.test.ts`

**Interfaces:**
- Produces:
  - `shiftFollowing(items: RunOfShowItem[], itemId: string, deltaMinutes: number): { id: string; plannedMinutes: number }[]`. It returns only the changed items, clamped to 0–2879.
  - `type Conflict = { itemId: string; kind: 'out_of_order' | 'overlaps_pinned' | 'past_hard_stop' | 'out_of_range' }`
  - `findConflicts(items: RunOfShowItem[], hardStop: number | null): Conflict[]`

- [ ] **Step 1: Write failing tests.**
  - `shiftFollowing`:
    - shifts later timed, unpinned items by +15
    - leaves pinned and TBD items unchanged
    - ignores items before the edited one
    - handles crossing midnight (1430 + 30 = 1460)
    - clamps at 2879
  - `findConflicts`:
    - `out_of_order` when an item's time is earlier than the previous timed item's
    - `overlaps_pinned` when 1080 + 30 runs into a pinned item at 1100
    - `past_hard_stop` when an item's start plus duration is past `hardStop`
    - TBD items are ignored for ordering
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - "Following" means a higher `position`, not a later time.
  - `overlaps_pinned` checks each item against the next pinned item by position.
  - `out_of_range` is reported for any shifted value that was clamped.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: run of show shifting and conflicts`.

### Task 3: Standard wedding template and applying templates

**Files:**
- Create: `lib/domain/runOfShowTemplates.ts`
- Test: `lib/domain/runOfShowTemplates.test.ts`

**Interfaces:**
- Consumes: `PlanningTemplate`, `templatesFor`.
- Produces:
  - `type TemplateItem = { title: string; momentKey: string | null; durationMinutes: number | null; pinned: boolean; vendors: Vendor[] }`
  - `runOfShowTemplateBodySchema` (zod: `{ items: TemplateItem[] }`)
  - `STANDARD_WEDDING: PlanningTemplate<{ items: TemplateItem[] }>`
  - `INSERTABLE_MOMENTS: TemplateItem[]`
  - `templateFromItems(items: RunOfShowItem[]): { items: TemplateItem[] }`, which drops people, songs, notes, scripts and times
  - `itemsFromTemplate(body, startMinutes: number | null): Omit<RunOfShowItem, 'id' | 'updatedAt'>[]`: times chained from `startMinutes` by duration, or all TBD when `null`

- [ ] **Step 1: Write failing tests.**
  - `STANDARD_WEDDING` has, in order: `cocktail_hour` (60, catering), `grand_entrance` (10, photo, video, coordinator), `welcome` (5), `first_dance` (5, photo, video), `dinner` (75, catering, pinned), `toasts` (20, photo, video), `parent_dance_1` (5, photo, video), `parent_dance_2` (5, photo, video), `cake_cutting` (10, photo, catering), `open_dancing` (90), `bouquet_garter` (10, photo), `last_dance` (5, photo, video), `send_off` (15, photo, video, coordinator).
  - `momentKey`s are unique.
  - `itemsFromTemplate(STANDARD_WEDDING.body, 1080)` gives `grand_entrance` at 1140.
  - `templateFromItems` strips songs and people.
  - `INSERTABLE_MOMENTS` keys: `processional`, `recessional`, `hora`, `money_dance`, `anniversary_dance`, `sparkler_exit`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement. Titles: "Cocktail hour", "Grand entrance", "Welcome / blessing", "First dance", "Dinner", "Toasts", "Parent dance", "Parent dance", "Cake cutting", "Open dancing", "Bouquet and garter toss", "Last dance", "Send-off".
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: standard wedding run of show template`.

### Task 4: DB access and DJ API

**Files:**
- Create: `lib/db/runOfShow.ts`
- Create:
  - `app/api/dj/[eventId]/run-of-show/route.ts`: POST add item, PUT apply template
  - `app/api/dj/[eventId]/run-of-show/[itemId]/route.ts`: PATCH fields, DELETE
  - `app/api/dj/[eventId]/run-of-show/reorder/route.ts`: PATCH
  - `app/api/dj/[eventId]/run-of-show/shift/route.ts`: POST
  - `app/api/dj/[eventId]/planning/route.ts`: PATCH header
  - `app/api/dj/[eventId]/run-of-show/template/route.ts`: POST save as template

**Interfaces:**
- Produces:
  - `lib/db/runOfShow.ts`:
    - `listRunOfShow(supabase, eventId): Promise<RunOfShowItem[]>`
    - `insertItem(eventId, item, afterPosition: number | null): Promise<RunOfShowItem>`, which shifts positions in an RPC or a single update
    - `updateItem(id, patch: Partial<Omit<RunOfShowItem, 'id' | 'position' | 'updatedAt'>>)`
    - `deleteItem(id)`
    - `reorderItems(eventId, ids)`
    - `replaceWithTemplate(eventId, items)`: one RPC `replace_run_of_show(p_event_id, p_items jsonb)` that deletes and inserts in one transaction (add it to `0054`)
    - `applyShift(changes: { id: string; plannedMinutes: number }[])`
    - `getPlanning(eventId): Promise<Planning>`
    - `updatePlanning(eventId, patch: Partial<Planning>)`, which merges on the server and validates with `planningSchema`
  - The PATCH body is zod-validated per field and only the sent fields are written.
  - Shift POST: `{ itemId, deltaMinutes }` → loads items, runs `shiftFollowing`, `applyShift`, returns the changed items.
  - A duplicate `moment_key` (23505) returns 409 `MOMENT_EXISTS`.

- [ ] **Step 1:** Write the db module and routes, following the trivia routes' auth shape (401/404).
- [ ] **Step 2:** `npx tsc --noEmit` and `npm run lint`. Expected: clean. (The routes are covered by the e2e in Task 5.)
- [ ] **Step 3:** Commit `feat: run of show API`.

### Task 5: Editor

**Files:**
- Create in `app/dj/[eventId]/(tabs)/planning/`:
  - `RunOfShowSection.tsx` (client)
  - `RunOfShowRow.tsx`
  - `RunOfShowItemEditor.tsx`
  - `PlanningHeaderForm.tsx`
- Create: `components/PeopleEditor.tsx` (client; used by the couple block, item editor and B2's couple page)
- Modify: `app/dj/[eventId]/(tabs)/planning/page.tsx` (replace the placeholder; load items, planning and templates)
- Test: `e2e/run-of-show.spec.ts`

**Interfaces:**
- Consumes: Task 4 routes, `SongPicker`, `formatAutosaveStatus`, `findConflicts`, `formatPlannedMinutes`, `parsePlannedTime`, `templatesFor`, `STANDARD_WEDDING`, `INSERTABLE_MOMENTS`.

- [ ] **Step 1: Write a failing Playwright test** (DJ logged in, seeded event with `starts_at` 17:00 local).
  1. Apply "Standard wedding" and see 13 rows.
  2. Grand entrance shows "6:00 PM": times chain from the event's local start time (5:00 PM), and an event without one gets TBD times.
  3. Change Cocktail hour to 5:15 PM with "Shift the items after this" on. Grand entrance becomes "6:15 PM", and Dinner (pinned) is unchanged.
  4. Add a person "Priya Raman" / "PREE-yuh RAH-mun" to Grand entrance.
  5. Drag Toasts above Dinner, then reload; the order and the person persist.
  6. Applying the template again asks "Replace the current run of show?"
  7. Add "Hora" from Add moment. It no longer appears in the menu afterwards.
  8. Duplicate First dance. The copy has no moment key, so B2 can't target it, and a second duplicate is allowed.
- [ ] **Step 2:** `npx playwright test e2e/run-of-show.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Rows are compact (time, title, song, pin icon, conflict marker).
  - A click expands the full editor.
  - Each field autosaves on blur or change with a PATCH of just that field.
  - The shift toggle appears after a time edit, defaults on, and posts to `/shift`.
  - Conflicts render inline from `findConflicts`.
  - `@dnd-kit/sortable` handles reorder.
  - Empty state: "Start from a template" (picker) or "Start blank".
  - "Save as template" prompts for a name.
  - The header form sits above the list.
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5:** Commit `feat: run of show editor`.

### Task 6: Print views

**Files:**
- Create: `app/dj/[eventId]/run-of-show/print/page.tsx`, `app/dj/[eventId]/run-of-show/print/print.css` (or a Tailwind `print:` variant)
- Create: `lib/domain/runOfShowPrint.ts`, `lib/domain/runOfShowPrint.test.ts`
- Modify: `RunOfShowSection.tsx` (buttons "Print DJ sheet" and "Print vendor sheet", opening in a new tab)
- Test: `e2e/run-of-show.spec.ts` (print cases)

**Interfaces:**
- Consumes: `listRunOfShow`, `getPlanning`, the DJ profile loader from A2 (`lib/db/djProfiles.ts`), `requireDjOwnedEvent`.
- Produces:
  - `type PrintView = 'dj' | 'vendor'`
  - `buildPrintSheet(items: RunOfShowItem[], planning: Planning, view: PrintView): PrintSheet`
  - `type PrintSheet = { rows: { time: string; title: string; duration: string | null; people: string[]; vendors: Vendor[]; cue: string | null; vendorNotes: string | null; song?: string; songNote?: string; script?: string; djNotes?: string }[]; couple: string[]; introduction: string; venueAndContacts: string; hardStop: string | null; lastUpdated: string | null }`
  - People format as `"Priya Raman (PREE-yuh RAH-mun), maid of honor"`. A missing phonetic or role drops its part.

- [ ] **Step 1: Write failing tests.** For `buildPrintSheet(…, 'vendor')`, rows have no `song`, `songNote`, `script` or `djNotes` keys. `'dj'` has them. `lastUpdated` is the newest `updatedAt`. The people format matches above.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3: Implement the page.**
  - `?view=dj|vendor`, defaulting to `dj`.
  - `metadata.robots` noindex.
  - Header: event name, local date (when `startsAt` is set), the couple block, venue and contacts, hard stop, DJ business name, "Last updated …".
  - Compact print typography for one page.
  - Responsive for phones.
  - A try/catch around loading falls back to a "Run of show unavailable" page.
- [ ] **Step 4: Add the e2e cases.**
  - The vendor view of the seeded run of show doesn't contain a script string set on Grand entrance. The DJ view does.
  - An event seeded without `starts_at` renders the print page without a date.

  Run it. Expected: PASS.
- [ ] **Step 5:** Commit `feat: run of show print views`.

### Task 7: Verify

- [ ] `npm run test`, `npm run lint`, `npm run build` and `npm run test:e2e` all pass.
- [ ] Manually check that the Standard wedding template with typical content prints on one page in Chrome's Save as PDF (Letter).
- [ ] Deploy note: apply `0054` before deploying the code.
