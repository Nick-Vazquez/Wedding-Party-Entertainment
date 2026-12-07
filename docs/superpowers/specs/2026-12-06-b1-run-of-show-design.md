# B1: Run of show + printable PDF

Source: [Guest Experience & Branding Backlog](https://claude.ai/artifact/EHvSFwJhDBmj9ZcQoWMpS9), B1.
Depends on: [Epic B foundation](2026-12-06-epic-b-foundation-design.md).

## Intent

The night's timeline, which wedding DJs keep today in Word or Google Docs and send to the couple, venue, photographer and coordinator. Building it here, from a template, replaces that document and becomes the single source the questionnaire (B2), exports (B3) and later the display, pre-event page and recap read from.

### What DJs do today (research, 6 Dec 2026)

Directional: mostly DJ trade blogs, WeddingWire and The Knot forums, and planning-tool docs.

- A run sheet is an ordered list of moments. Each has a planned clock time, but moments actually start on a cue ("catering cleared plates"), not on the minute.
- A few items are fixed: venue hard stop, dinner service, sunset photos. The rest slide. Cocktail hour is the usual buffer.
- The couple supplies names, pronunciations and songs. The DJ reviews and freezes the sheet about a week out, then distributes it.
- One master, two versions: the full DJ/MC sheet, and a vendor sheet without scripts or song detail.
- Top pain points: mispronounced names, introducing the wrong people, and versions drifting apart between email and Word copies.

## Goals

- A DJ builds a wedding timeline from the template in under 10 minutes and gets a one-page PDF.
- Names carry phonetic spellings next to them, everywhere they print.
- Changing one time can shift the items after it, without moving the fixed ones.
- Every printed copy says when it was last updated.

## Non-goals (not in v1)

- Live use on the night: "we just started X", running-late offsets, now/next view. Planned for a later version; v1's data keeps room for it.
- Feeding the display (A5), pre-event page (A6) or recap (A7).
- Multi-day events (mehndi, sangeet, ceremony and reception on different days).
- Server-generated or emailed PDFs.
- Client edits. The couple contributes through B2 only.
- Linking announced people to the guest list.

## Anti-goals

- Timing that auto-starts or auto-advances by the clock.
- A vendor sheet that leaks MC scripts or private notes.

## Approaches

Storage follows the foundation's hybrid (picked there): one row per item, flexible parts in zod-checked jsonb.

Timing:
1. **Clock time plus duration, with pinned items (picked).** Matches how DJs think (clock anchors, cue-driven reality) and gives the later live mode what it needs.
2. **Durations only, times computed from the start.** Breaks on gaps and fixed vendor times.
3. **Clock times only.** No basis for shifting or conflict checks.

PDF:
1. **Print-styled route plus the browser's "Save as PDF" (picked).** No new dependency, reuses the editor's components.
2. **Server-generated PDF (`@react-pdf/renderer` or headless Chromium).** Only needed for automatic emailing. Headless Chromium is heavy on serverless.

## Scope

### Data

Migration `run_of_show_items`:

- `id`, `event_id` (cascade), `position` int (unique per event, deferrable, as on `questions`).
- `title` text not null (the moment, such as "First dance").
- `moment_key` text null: a stable key from the template (`grand_entrance`, `first_dance`, …), null for custom items. B2 uses it to place songs and names. Later, A5 reads it. Unique per event (partial unique index on `(event_id, moment_key)` where not null), so B2 always has at most one target. "Duplicate" clears the key on the copy. The "Add moment" menu hides keyed moments already present.
- `planned_minutes` int null: minutes after midnight on the event's day, in the event's timezone. Null means "TBD". The range runs 0–2879, so the night can run past midnight (25:30 prints as 1:30 AM). It doesn't depend on `starts_at`, so an event without a date still has a timeline.
- `duration_minutes` int null, non-negative.
- `pinned` boolean default false: a fixed time that shifting never moves.
- `song` jsonb null (SongRef), `song_note` text null (version, start or fade point).
- `people` jsonb not null default `[]`: `{ name, phonetic, role, partner }`, all strings, only `name` required. Zod-checked; invalid entries are dropped on parse.
- `script` text null (MC announcement), `cue` text null (who gives the go).
- `vendors` text[] not null default `{}`, from a fixed list checked in zod: `photo`, `video`, `catering`, `venue`, `coordinator`, `officiant`.
- `vendor_notes` text null (prints on both sheets), `dj_notes` text null (DJ sheet only).
- `updated_at` (foundation trigger).
- RLS: owning DJ only. Reorder through one RPC, following `reorder_questions`.

Header, in `events.planning` (new jsonb, zod-checked like `branding`, every field with its own `.catch`). It prints at the top of both sheets:

- `couple`: `{ people: { name, phonetic }[], introduction }`. The couple's names with phonetic spellings, and how to introduce them ("Mr. and Mrs. Raman", "Priya and Dev"). This is the MC's most important line, so it heads the sheet instead of living inside one moment. B2's "About you" fills it.
- `venueAndContacts`: free text (venue, room, planner and catering contacts).
- `hardStop`: minutes, on the same scale as items.

No `started_at` column yet. The live version adds it.

### Editor

Planning tab, "Run of show" section.

- A header form above the list: couple (names, phonetics, introduction), venue and contacts, hard stop.
- Empty state: "Start from a template" (built-in "Standard wedding" plus the DJ's saved ones) or "Start blank".
- A compact list in order, one row per item showing time, title, song and a pin marker. Drag to reorder (`@dnd-kit`).
- Clicking a row expands its editor with every field. Song search uses `/api/music/search` with a free-text fallback.
- Add an item below any row, duplicate, delete.
- Autosave per field, with the existing `autosaveStatus` indicator.
- "Save as template" stores the current items (without event-specific people, songs and notes) as a `run_of_show` template in `planning_templates`.
- "Apply template" on a non-empty run of show asks to replace it.

### Timing

Pure functions in `lib/domain/runOfShow.ts`, Vitest-covered:

- `shiftFollowing(items, itemId, deltaMinutes)`: shifts the timed, unpinned items after `itemId` by the delta. Pinned and TBD items stay.
- `findConflicts(items, hardStop)`: an item's time falls before the previous timed item's, an item runs into a pinned item (`planned + duration > pinned.planned`), or anything runs past the hard stop.
- When the DJ changes a time, a "Shift the items after this by +15 min" toggle appears, on by default. Conflicts show inline on the affected rows; they never block saving.

### Standard wedding template

In order, each with a `moment_key`, default duration and vendor tags:

cocktail hour (60, catering), grand entrance (10, photo, video, coordinator), welcome / blessing (5), first dance (5, photo, video), dinner (75, catering, pinned), toasts (20, photo, video), parent dance 1 (5, photo, video, key `parent_dance_1`), parent dance 2 (5, photo, video, key `parent_dance_2`), cake cutting (10, photo, catering), open dancing (90), bouquet and garter toss (10, photo), last dance (5, photo, video), send-off (15, photo, video, coordinator).

Insertable from an "Add moment" menu: ceremony block (processional, recessional), hora, money dance, anniversary dance, sparkler exit.

### Print views

Route `/dj/[eventId]/run-of-show/print?view=dj|vendor`, print CSS, DJ only, `noindex`.

- Header: event name, date, a couple block (names with phonetics, introduction), venue and contacts, hard stop, DJ business name (A2), "Last updated <time>" (newest `updated_at` among items and `events.planning`).
- DJ sheet: everything. Names print as "Priya Raman (PREE-yuh RAH-mun), maid of honor".
- Vendor sheet: time, moment, duration, people with phonetics, vendor tags, cue, vendor notes. It leaves out the song, song note, script and DJ notes.
- Targets one page for the standard template at default content, with compact type. Longer timelines flow to more pages.
- It reads well on a phone, for DJs who keep it on a tablet or phone instead of paper.
- An empty or broken run of show still renders a page saying so. Generated assets never fail.

## Testing

- Vitest: `shiftFollowing` (pinned, TBD, past midnight), `findConflicts`, `planned_minutes` formatting across midnight, people and vendor parsing, template application.
- Playwright: build from the template, edit a time with shift on, reorder, open both print views, and confirm the vendor sheet has no script text.

## Done when

A DJ builds a wedding timeline from the template in under 10 minutes and saves a one-page PDF from the print view.

## Calls made while writing (check these)

- Time is stored as minutes on the event's day, not a timestamp. Changing the event date or timezone doesn't break the timeline.
- Shifting is a per-edit toggle, on by default, not an automatic rule.
- Dinner is pinned in the template. Other items aren't.
- `moment_key` is unique per event. Parent dances are two template items (`parent_dance_1`, `parent_dance_2`, titled "Parent dance", for the DJ to rename), since each takes its own song.
- The vendor list is fixed in v1, with no custom vendors.
- Phonetic spellings print on the vendor sheet too. Photographers and coordinators cue off names.
- Venue and contacts are one free-text field, not structured contacts.
- The couple block prints on the vendor sheet too (picked by the user over capturing the couple on the grand entrance item).
- "Save as template" drops people, songs and notes, which are event-specific.

## Left to the builder

Row and expanded-editor layout (design tokens only), print typography, how the shift toggle is presented, and the exact RPC signatures.
