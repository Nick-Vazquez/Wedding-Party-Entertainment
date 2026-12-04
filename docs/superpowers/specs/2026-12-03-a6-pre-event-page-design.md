# A6: Pre-event landing page

Source: [Guest Experience & Branding Backlog](https://claude.ai/artifact/EHvSFwJhDBmj9ZcQoWMpS9), A6.
Depends on: [Epic A foundation](2026-12-03-epic-a-foundation-design.md), [A2](2026-12-03-a2-dj-profile-footer-design.md), [A3](2026-12-03-a3-requested-by-design.md).

## Intent

Give the shared link something to do before the day, at the same URL guests use during the event.

## Scope

### Phase

- A pure function in `lib/domain` returns `pre-event` or `live` from `startsAt`, the override and the current time.
- `live` starts 2 hours before `startsAt`. No start time means `live`.
- Setup pane override: auto (default), pre-event, live.
- An open page switches at the flip time, or when the DJ changes the override, without a reload.

### Pre-event `/event`

- Logo, name, subtitle, date and time, countdown, DJ footer (A2).
- "Find your table" only when "Seating published" is on (default off).
- "What gets you on the dance floor?" link to song requests, when the song requests app is on.
- No trivia link and no live display link.

### Song pre-requests

- The same request page and list as live, with device votes and the claim rule from A3.
- Migration: `song_requests.pre_event boolean not null default false`, set by the server from the phase.
- Pre-requests stay in the queue on the night. The DJ queue tags them "pre-event".
- Separate toggle for requester names on the guest list before the event, default off. The A3 toggle governs the live phase only. The DJ always sees names.

### Direct links before the event

- `/play` says trivia isn't open yet.
- `/find` says seating isn't published yet, unless it is.
- `/display` is unaffected.

### Setup pane

A Guest pages section: phase override, Seating published, pre-event requester names. App on/off stays where it is. All new options live in `events.branding`.

## Not in v1

- RSVP.
- Public schedule (comes from B1).
- Separate per-app settings for the pre-event phase beyond those above.
- Feeding pre-requests into B2 and B3 (those don't exist yet).

## Approaches

When the page goes live:

1. **Hours before start, with override (picked).** Early arrivals see the live page.
2. **Midnight on the event date.** No countdown on the day.
3. **At start time.** Early guests can't find live features.
4. **Manual only.** A forgotten press strands the room.

Pre-request visibility: **shared list with votes (picked)** over private-to-DJ or visible without voting.

## Testing

- Vitest: phase function (boundaries, override, no start time), name visibility by phase.
- Playwright: pre-event page contents, seating toggle, a pre-request tagged in the DJ queue, override to live.

## Done when

The DJ can control pre-event visibility in Guest pages, and the page changes to the live hub without anyone reloading.

## Calls made while writing (check these)

- The backlog's "each app's pre-event visibility" is met by the app on/off settings plus the toggles above.
- "Seating published" only affects the pre-event phase.
- The 2-hour lead is fixed, not configurable.

## Left to the builder

Layout (design tokens only) and how the open page learns of override changes.
