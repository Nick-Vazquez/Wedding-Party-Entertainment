# A7: Post-event recap

Source: [Guest Experience & Branding Backlog](https://claude.ai/artifact/EHvSFwJhDBmj9ZcQoWMpS9), A7.
Depends on: [A1](2026-12-03-a1-link-previews-design.md), [A2](2026-12-03-a2-dj-profile-footer-design.md), [A3](2026-12-03-a3-requested-by-design.md), [A4b](2026-12-03-a4b-table-majority-design.md), [A5](2026-12-03-a5-all-night-display-design.md), [A6](2026-12-03-a6-pre-event-page-design.md).

## Intent

The most shareable page the app makes, and where word of mouth happens. Couples who want it kept to themselves can have that.

## Scope

### Ending the event

- Migration: `events.ended_at`.
- "End event" button on the DJ event page, with undo ("Reopen").
- Safety net: an event with a start time counts as ended 12 hours after `starts_at`. This is computed, with no scheduled job.
- Reopening turns the safety net off for that event.
- A6's phase function gains `ended`, which wins over the phase override.
- Open guest pages switch without a reload.

### Content

- Logo, event name, date.
- Final trivia standings, if trivia was played.
- "Requested songs played", with requester names only if the A3 toggle is on.
- The most-voted request.
- DJ footer (A2).

Empty sections are hidden.

### Public recap (default)

Shown at `/event/[code]`.

### Private recap

- Setup pane toggle "Keep recap private", default off.
- The recap lives at an unguessable URL and asks for a password.
- The DJ portal shows both the URL and the password, with copy buttons. Both are generated for the DJ, who can change the password.
- Both are stored in a new table readable and writable only by the owning DJ, never on `events`. The password must be readable back, so it is not stored only as a hash.
- The password is checked on the server. No recap content is sent before it passes. The device remembers a pass.
- `/event/[code]` shows a thank-you card: logo, names, "Thanks for celebrating with us", DJ footer. It gives no hint of the private URL.
- The private URL is `noindex`.

### Preview card

The public recap gets its own card, reusing A1's route, with the phase in the version hash. In private mode both URLs preview with logo and names only.

### Other guest routes after the end

`/play` and `/requests` show that the event is over and link to `/event/[code]`. The API rejects new requests and answers.

## Limits

The password protects the page. Request and trivia data stay publicly readable through the database API until the security pass.

## Not in v1

- Full setlist of unrequested songs (needs a play history, C2).
- Photos, downloads, or guest comments.
- Password attempt limiting (security pass).

## Approaches

1. **Manual button with a 12-hour safety net (picked).** The recap always appears.
2. **Manual only.** A forgotten press means no recap.
3. **Automatic only.** Can flip at the wrong time.

In private mode the normal link shows a **thank-you card (picked)**, over a password prompt or leaving the live hub up.

## Testing

- Vitest: ended rule (manual, 12 hours, reopened), recap assembly, name visibility.
- Playwright: ending switches an open page, private mode shows the thank-you card, wrong and right password.

## Done when

Ending the event switches open guest pages without a refresh, and a private recap is reachable only through its URL and password.

## Calls made while writing (check these)

- Requester names on the recap follow the live-phase toggle, even in private mode.
- New requests and answers are refused after the end.
- The `/display` page falls back to the welcome scene without the join QR code.

## Left to the builder

Recap layout (design tokens only), password generation format and how a pass is remembered.
