# 02 — Guests pane: bounded list, search, tables move in

**Raised:** 2026-12-07, manual testing (DJ Guests tab)
**Status:** Decided 2026-12-07. The mobile table filter follow-up is decided in [05](05-mobile-table-filter.md).
**Implemented:** 2026-12-08, Wave 1B (implementation log D-14, D-19 to D-27). The mobile table filter (decision 6) followed in Wave 2C as a phone chip row ([05](05-mobile-table-filter.md), D-52 to D-55). Added beyond the doc: an "Unassigned" filter entry (D-21), and the delete dialog also names the trivia answers that cascade with the table (D-20).
**Standards recorded:** S3 (bounded scrolling list), S4 (rows are read-only until edited), S5 (responsive editor surface), S1 applied (search clear)

## Decisions (2026-12-07)

1. **Order:** Seating switch, then Tables, then Guests.
2. **Row editor:** a bottom sheet on mobile, a side panel on desktop (D7).
3. **Delete table:** unassign the seated guests, after a modal confirmation that states the count.
4. **"Seating published"** moves from Settings → Guest pages to the Guests tab.
5. **Desktop:** tables as a filter rail at `xl` (D7).
6. **Mobile table filter:** a follow-up. **Done** 2026-12-08: a chip row, designed in [05](05-mobile-table-filter.md). Phones get a mobile-friendly way to filter by table (for example a chip row or a filter sheet). The design is deferred, and search covers it until then.

## Gripe

- The guest list should have a maximum height and scroll vertically when it overflows. Lazy vs. eager loading is unknown.
- It needs a search.
- Table names and floorplan uploads belong in the Guests pane, not on the main Settings page.

## Current behaviour

`app/dj/[eventId]/(tabs)/guests/page.tsx`:

- Every guest row is a live edit form: name input, table `<select>`, Save, Remove. There's no read state. The page grows by about 50px per guest (about 100px when the row wraps on mobile). A 200-guest wedding is roughly 10,000–20,000px of form.
- DOM cost: each row's `<select>` repeats every table as an `<option>`. 200 guests × 25 tables is about 5,000 option nodes, plus 200 server-action forms.
- "Add guest" sits **below** the list. With a long list, the most common setup action is off-screen.
- There's no count, no "unassigned" view, and no search.
- `listGuestsForEvent` (`lib/db/guests.ts:31`) loads every guest, sorted by name. That's already eager.

`app/dj/[eventId]/(tabs)/settings/page.tsx`, Tables card:

- Tables are listed with a floorplan thumbnail and a per-row file input plus "Upload floorplan". That's one file input per table, always visible.
- There's no rename and no delete for a table: `lib/db/tables.ts` only has `createTable` and `updateTableFloorplanUrl`.
- "Seating published", the toggle that decides whether guests see the table finder, lives in a third place: the Settings "Guest pages" card.
- Trivia also depends on tables (scoring is per table). The code comment "Tables come early: trivia and seating both need them" explains why they ended up in Settings.

## Target layout

```
Guests tab
┌ Seating ────────────────────────────────┐
│ [■] Seating published   (finder visible)│
└─────────────────────────────────────────┘
┌ Tables (12) ────────────────────────────┐
│ 1          [map]   8 guests          ›  │
│ 2          [map]  10 guests          ›  │
│ Head table  —      6 guests          ›  │
│ [ Table label                ] [Add]    │
└─────────────────────────────────────────┘
┌ Guests (142 · 9 unassigned) ────────────┐
│ [ Search guests or tables        (⊗) ]  │  sticky
│ [ Guest name     ] [Table ▾] [Add]      │  outside the scroll
│ ┌─────────────────────────────────────┐ │
│ │ Ana Alvarez             Table 3   › │ │  max-height,
│ │ Ben Brooks              —         › │ │  scrolls
│ │ …                                   │ │
│ └─────────────────────────────────────┘ │
└─────────────────────────────────────────┘
```

## Design issues and recommendations

### D1. Loading: eager, filter on the client, no virtualisation

Wedding guest lists are about 50–300 rows. That's small enough to load at once (the current query already does), filter in memory, and render plainly. Lazy loading or pagination adds server round trips to a search a DJ expects to be instant. Virtualisation (a windowed list) isn't needed under about 1,000 *lightweight* rows.

The real performance problem is row weight, not row count. Fix it with S4 (read-only rows), not virtualisation. Revisit if events above about 500 guests show up.

### D2. Bounded scroll on mobile: avoid scroll traps

A nested scroll area on a phone is a known hazard. A finger that lands on the list scrolls the list, not the page, so a list filling the viewport traps the user. Recommendations:

- Cap the list at `max-h-[60dvh]`. Use `dvh`, not `vh`. iOS `vh` ignores the collapsing URL bar and the keyboard, so a `vh` cap overflows the visible area once the search keyboard is open.
- Leave page chrome visible above and below so there's always a non-list surface to scroll the page.
- Keep the default scroll chaining. Don't set `overscroll-behavior: contain`. When the list hits its end, the gesture should hand off to the page; `contain` would turn the list into a dead end.
- Search and Add sit **outside** the scroll area so they never scroll away.
- Show a visible edge cue (a fade or shadow at the bottom) when more rows are below. A clipped list with no cue looks complete.

### D3. Search behaviour

- Filter as you type, with no submit button.
- Case- and accent-insensitive substring match on the guest name **and** the table label. Typing "head" shows the head table's guests.
- Use a plain substring match, not the fuzzy `search_guests` RPC the guest table finder uses. For an admin filter, predictable beats forgiving. Fuzzy ranking reorders the list while the DJ types.
- Use the S1 inline clear. Clearing restores the full list and keeps focus in the search field.
- When nothing matches, show "No guests match "{q}"" plus a shortcut, **Add "{q}" as a guest**, that pre-fills the add form. Searching first and adding on a miss is how a DJ avoids duplicates.

Option considered: merge search and add into one input (a combobox that offers "create"). It's tidier, but it hides the table picker for the add case. Rejected for now. The no-match shortcut gets most of the benefit.

### D4. Rows are read-only until tapped (S4)

- Row shows name and table label (or "—" when unassigned), plus a `›` affordance.
- Tapping a row opens its editor (name, table, Save, Remove) in the S5 surface: a bottom sheet below `lg`, a side panel at `lg` and up.
- Only one row is open at a time.
- This also settles triage backlog item "Read vs. edit in list rows" (questionnaire 01), so one standard covers both.

### D5. Tables move to the Guests tab

- Tables card: label, floorplan thumbnail, and guest count. The count is new and cheap (derived from the guests already loaded). It answers "is this table full?"
- Tapping a table opens its edit view: label, floorplan upload or replace, delete.
  - Rename and delete are **new capabilities**, not just moved UI. `lib/db/tables.ts` has neither.
  - Delete unassigns seated guests (decided). The modal confirmation names the count: "Delete Table 4? 8 guests will be unassigned." With zero guests, say so ("No guests are seated here"), so the modal never reads as boilerplate.
- One file input lives in the edit view, not one per row.
- "Seating published" moves here from Settings → Guest pages. It's the go-live switch for exactly this data.
- Trivia depends on tables. The Trivia tab's no-tables empty state should link to Guests → Tables, so the dependency stays discoverable after the move.
- Table ordering uses the natural-sort comparator from triage 03.

### D6. Tab naming

Once it holds tables, floorplans and the publish switch, the tab is about seating as much as guests. Options: keep "Guests", or rename to "Seating". Recommendation: keep **Guests**. It's what the DJ looks for first, and tables read naturally as part of the guest list.

### D7. Desktop layout (`lg` and up)

On desktop the stacked mobile layout wastes width (the DJ shell caps at `max-w-5xl`; see [03](03-dj-web-layout.md)). Proposed:

```
xl (≥1280)
┌ Seating switch ─┐┌ Guests (142 · 9 unassigned) ───┐┌ Ana Alvarez ──────── ✕ ┐
│ Tables (12)     ││ [ Search                  (⊗)] ││ Name  [Ana Alvarez   ] │
│ ▸ All guests    ││ [ Name   ] [Table ▾] [Add]     ││ Table [3           ▾] │
│   1      8   ›  ││ Ana Alvarez       Table 3  ◂── ││                        │
│   2     10   ›  ││ Ben Brooks        —            ││ [Remove]       [Save]  │
│   Head   6   ›  ││ …                              ││                        │
│ [ label ][Add]  ││                                ││                        │
└─────────────────┘└────────────────────────────────┘└────────────────────────┘
  ~280px rail         flexible list                    ~380px side panel
```

- **Tables become a filter rail.** Clicking a table row filters the guest list to that table ("All guests" resets). The table's `›` opens the table editor in the side panel. The rail turns tables from a separate list into a view onto guests. That's the main thing desktop width buys here.
- **Side panel, not an expanding row (decided).** An expanding row pushes the rows below it down, so the list jumps on every open. A side panel keeps the list still and the selected row highlighted, and moving to the next guest is one click with no close and reopen. The expanding row stays the right choice for short, inline content (S5 notes the exception).
- At `lg` (1024–1279) there's no room for three columns. The rail collapses into a table filter `<select>` above the list, and the side panel overlays the list from the right.
- Below `lg`: the stacked mobile layout from the target diagram, with a bottom sheet.

## Follow-ups

- ~~Mobile table filter (decision 6). Design it alongside the "search filters as you type" candidate standard so filter and search compose.~~ Done: [05](05-mobile-table-filter.md) and S17, built in Wave 2C.

## Test gap

- Search filter (domain helper, pure):
  - Matches on name and on table label.
  - Accent-insensitive ("José" matches "jose").
  - Empty query returns everything.
- Table delete unassigns guests (DB or route test).
- Guest count per table (pure).
