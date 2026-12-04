# A2: DJ business profile and footer

Source: [Guest Experience & Branding Backlog](https://claude.ai/artifact/EHvSFwJhDBmj9ZcQoWMpS9), A2.
Depends on: [Epic A foundation](2026-12-03-epic-a-foundation-design.md), [A1](2026-12-03-a1-link-previews-design.md).

## Intent

Guest surfaces become lead generation for the DJ, without displacing the couple's brand. A guest who taps "Music by …" lands on the DJ's booking page.

## Scope

### Data

- Migration: `dj_profiles` with `dj_user_id uuid primary key references auth.users(id)`, `business_name`, `logo_url`, `booking_url`, `instagram_handle`. All but the key are nullable.
- RLS: owner writes, public reads.

### Account page

- New page `/dj/account`, linked from the DJ event list and the setup pane.
- Fields: business name, logo upload, booking URL, Instagram handle.
- The server accepts only `http`/`https` booking URLs. The handle is stored without `@` and limited to valid Instagram characters.
- Logo upload follows the event logo's size limit and storage pattern.

### Setup pane

- Toggle "Show DJ footer", stored as `showDjFooter` in `events.branding`, default on.

### EventConfig

- The resolver reads the event DJ's profile and adds `djFooter: { name, logoUrl, href } | null`.
- `djFooter` is null when there is no profile, the business name is blank, or the toggle is off.
- `href` is the booking URL, else the Instagram profile URL, else null.
- The rule lives in a pure function in `lib/domain`.

### Surfaces

- `/event`, `/find`, `/play`, `/requests`: footer "Music by <business> →", with the logo if set. It opens `href` in a new tab. With no `href`, it is plain text without the arrow.
- `/display` and `/requests/…/display`: name and logo, never a link.
- Preview card: a small "Music by <business>" text line. Add the name to A1's version hash.

## Not in v1

- A public DJ landing page.
- Click analytics.
- Account-level defaults for new events beyond the profile itself.
- Instagram as a second visible link.

## Approaches

1. **Resolve live in `EventConfig` (picked).** Profile edits update every event, for one extra query.
2. **Copy the profile onto the event at creation.** Allows overrides, but old events go stale.
3. **Database view joining events and profiles.** One query, but fallback rules split between SQL and TypeScript.

## Testing

- Vitest: `djFooter` rules (each null case and `href` fallback), URL and handle validation.
- Playwright: footer shows on `/event` with the booking link, and disappears when toggled off.

## Done when

A DJ with a profile sees the footer on every event, and can hide it per event.

## Calls made while writing (check these)

- `/requests/…/display` is treated like `/display`.
- Hiding the footer also removes "Music by" from the preview card.

## Left to the builder

Footer styling (design tokens only), account page layout and the storage path for DJ logos.
