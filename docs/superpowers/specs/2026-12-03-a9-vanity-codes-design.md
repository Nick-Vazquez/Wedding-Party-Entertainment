# A9: Vanity join codes

Source: [Guest Experience & Branding Backlog](https://claude.ai/artifact/EHvSFwJhDBmj9ZcQoWMpS9), A9.
Depends on: [Epic A foundation](2026-12-03-epic-a-foundation-design.md), [A4](2026-12-03-a4-auto-seat-design.md) (device state keyed by event ID).

## Intent

A code that is easy to read off a sign and share, without breaking anything already printed or texted.

## Scope

- Setup pane field in Branding: A–Z and 0–9, 4–12 characters, uppercased, availability checked inline.
- Migration: `event_join_codes` holding every code an event has had. Codes are unique across all events, enforced by the database, and one per event is current. Existing codes are backfilled.
- Generated codes for new events are recorded the same way and can't collide with aliases.
- `getEventByJoinCode` resolves any of an event's codes. Aliases serve the same page without a redirect.
- Old codes are permanent. No other event can claim them while the event exists.
- A DJ can switch back to one of the event's own old codes.
- The QR code, shared links and the display use the current code.
- Guests stay signed in.
- A small blocked list (reserved words and obvious profanity).
- At most 5 codes per event.

## Not in v1

- Releasing an alias.
- Custom paths or domains.

## Approaches

1. **Permanent aliases (picked).** Printed QR codes keep working.
2. **Warn and break old codes.** Less work, but breaks anything already shared. The backlog allows it only if aliasing takes more than a day.

## Testing

- Vitest: code validation, normalisation, blocked list.
- Playwright: old and new codes both resolve, a joined guest stays signed in, a taken code is rejected.

## Done when

`/event/SARAHTOM26` and the old code both resolve, and guests who already joined stay signed in.

## Calls made while writing (check these)

- The blocked list and the 5-code limit are additions to the backlog.
- Deleting an event frees its codes.

## Left to the builder

Table shape, what happens to `events.join_code`, and the blocked list's contents.
