# A1: Link previews

Source: [Guest Experience & Branding Backlog](https://claude.ai/artifact/EHvSFwJhDBmj9ZcQoWMpS9), A1.
Depends on: [Epic A foundation](2026-12-03-epic-a-foundation-design.md) (`EventConfig`, `startsAt`, `timezone`).

## Intent

Event links get texted before the event and today preview as a bare URL. A pasted link should show the couple's brand: their logo, names and date.

## Scope

### Metadata

- `generateMetadata` on `/event/[code]` and `/find/[code]`.
- Title: event name. Description: subtitle and date, omitting whichever is missing.
- Open Graph and large-card Twitter tags pointing at the image URL below, with width and height.
- Absolute URLs need a configured site origin (`metadataBase`).
- No app name or site name on the card.
- Unknown code: generic title and generic card.

### Image route

- `GET /api/og/[code]?v=<hash>` returns a 1200×630 PNG drawn with `ImageResponse`.
- Layout: logo large and centred, event name, then date and start time in the event's timezone.
- `v` is a hash of the fields on the card (name, logo URL, start time, timezone), from a pure function in `lib/domain`.
- The logo is fetched and converted to PNG with `sharp` at render time.
- Reads through the public path, with no cookies assumed.

### Fallbacks

The route never returns an error.

| Case | Card |
| --- | --- |
| Unknown code, lookup failure or render failure | Generic card |
| No logo, or logo can't be fetched or converted | Event name and date, no logo |
| No start time | Logo and name, no date |

A fallback caused by a failure must not be cached as long as a successful card.

### Noindex

All guest routes send `robots: noindex`: `/event`, `/find`, `/play`, `/requests`, `/requests/…/display` and `/display`.

## Not in v1

- "Music by" line (A2 adds it, and adds its fields to the hash).
- Cards for `/play`, `/requests` or the display routes.
- Setup pane options. The card uses existing event details and logo.
- Theming. Colors come from design tokens' values only.

## Approaches

1. **One route handler referenced from `generateMetadata` (picked).** One renderer and a data-based version param, with metadata wired by hand.
2. **`opengraph-image` file convention.** Less wiring, but file metadata overrides `generateMetadata`, and its automatic hash is not expected to change with event data.
3. **Pre-generate on save into Storage.** Fastest for scrapers, but every save path must regenerate.

## Testing

- Vitest: hash function, description and date formatting.
- Route test: each fallback case returns a PNG with status 200.
- Playwright: `/event/[code]` has the title, image tag and `noindex`.

## Done when

Previews render in iMessage, Slack, WhatsApp and Messenger, checked with a preview debugger. This needs a publicly reachable deployment or tunnel.

## Calls made while writing (check these)

- A missing logo shows name and date rather than the generic card the backlog describes.
- The card shows start time as well as date.
- A2's footer and "Music by" are the only planned additions to the card.

## Left to the builder

Card styling, hash algorithm and cache lifetimes. Read `node_modules/next/dist/docs` for metadata, route handlers and caching first.
