# QR Code Generator for Event Link

## Intent / Why

DJs print event QR codes on signage/invites so guests can scan to reach the
event landing page (`/event/[sessionCode]`). Today there's no way to generate
one — DJs would have to use a third-party QR site, losing any event branding
and requiring a manual round trip outside the app. This feature generates
the QR on-demand, branded with the DJ's event logo, downloadable as PNG or
SVG directly from event settings.

## Goals

- DJ can generate a QR code encoding the public event landing page URL for
  their event.
- Downloadable as PNG (for print) and SVG (for scalable/vector use).
- If the event has a logo (see "Event landing page header" feature, event
  `logo_url` column), the QR embeds it centered, so the code reads as
  on-brand signage rather than a generic QR.
- Fast enough to render on page load for a live preview (no background job).

## Non-Goals

- Per-guest unique QR codes / check-in scan tracking. (Explicitly ruled
  out — this is a single shared event-link QR, not attendance tracking.)
- Custom QR styling beyond the center logo (dot shapes, colors, frames).
- QR analytics (scan counts).
- Uploading a *QR-specific* logo separate from the event's logo. The QR
  reuses `events.logo_url`; there is no QR-specific logo concept.
- The full event-header settings experience (subtitle, dates, polished logo
  management UI) — that's a separate feature (tracked independently). This
  ticket adds just enough (`logo_url` column + storage bucket + a minimal
  upload control) to make the logo-branded QR real and testable now, without
  waiting on that other work to land first.

## Anti-Goals

Would count as failure even if "technically working":
- A QR that fails to scan reliably once a logo is embedded (logo must stay
  within the error-correction budget).
- Requiring the DJ to leave the app to get a usable file.

## Constraints

- No existing QR, image-compositing, or base-URL-env convention in this
  codebase (confirmed via grep: no `qrcode`/`sharp`/`canvas` deps, no
  `NEXT_PUBLIC_SITE_URL`-style var).
- `events.logo_url` does not exist yet either (no column, no migration).
  This ticket owns adding it — see "Logo storage" below — rather than
  blocking on the separate event-header feature that will later build the
  full settings UI around it.
- Guest landing page is public/anon-readable already (`getEventByJoinCode`),
  so the encoded URL requires no auth token — it's just the plain path.
- DJ-only feature: generation endpoint must be gated through the existing
  `requireDjOwnedEvent` guard, same as the rest of `app/dj/[eventId]/...`.
- `sharp` is this app's first native/binary dependency. Settling it here
  rather than leaving open: standard Vercel Node serverless functions
  bundle sharp's prebuilt binaries fine — pin `export const runtime =
  'nodejs'` explicitly on the route (don't rely on the default) so it can
  never accidentally run on Edge.
- Logo URLs are plain public Supabase Storage URLs (same pattern as
  `lib/storage/floorplans.ts` — public-select bucket policy, not signed/
  expiring), so the route can fetch them directly at render time with no
  caching/expiry handling needed.

## Approaches Considered

1. **`qrcode` npm package, server-rendered, manual center-logo overlay
   (chosen).** Tiny, pure-JS, no native build step. Generates SVG strings
   and PNG buffers directly. Logo overlay done by post-processing: for SVG,
   splice in an `<image>` + white backing `<rect>` at the center; for PNG,
   composite with `sharp` (new dep — pure install, no native-canvas
   headaches on Vercel). High (`H`) error-correction level tolerates ~30%
   data-area loss, so a logo at ~20% width-ratio stays reliably scannable.
2. **`qr-code-styling`.** Built-in logo support, nicer dot-styling options,
   but it's designed to run in a browser canvas/DOM context, not a Node
   server route returning a file. Would mean generating client-side and
   roundtripping to a download, or awkward server-side DOM shimming.
   Heavier, fights the "give me a file" server-rendered model.
3. **Third-party QR API (e.g. goqr.me).** Zero code, but means guest/event
   data and branding leave our infra for a core interaction, and we're
   dependent on an external service's uptime for a feature inside DJ
   settings. Rejected — no real benefit over a 5kb local package.

Went with **(1)**: `qrcode` + `sharp`, server-rendered.

## How It Works

**Logo storage (new, owned by this ticket):**
- Migration adds `events.logo_url text` (nullable, default null).
- New Supabase Storage bucket `event-logos`, modeled directly on the
  `floorplans` bucket migrations (`0007`/`0008`): public-select policy,
  per-user-folder-scoped insert/update, `allowed_mime_types` restricted to
  `image/png`, `image/jpeg`, `image/svg+xml`, `image/webp`.
  `lib/storage/eventLogos.ts` exports `uploadEventLogo(file, userId)`
  mirroring `uploadFloorplan`.
- A minimal upload control in the QR settings card only (plain `<input
  type="file">` + server action → `uploadEventLogo` → persist URL via a
  new `updateEventLogoUrl` in `lib/db/events.ts` → `redirect`). This is
  deliberately bare — no cropping, no preview polish, no subtitle/dates
  fields. The event-header feature will later replace this with its own
  fuller settings UI; this ticket's control just needs to exist so the
  logo-branded QR path is real and testable today.

**Encoded URL:** derived server-side from the incoming request, not a new
env var — `new URL(request.url).origin` inside the route handler gives the
correct scheme+host in both local dev and prod (Vercel sets this correctly
per-request). Encoded value: `{origin}/event/{joinCode}`.

**Route:** `app/api/dj/[eventId]/qrcode/route.ts`
- `GET` only, query params `format=png|svg` (default `svg`).
- Auth: `requireDjOwnedEvent(eventId)` — same guard pattern as settings page.
- Loads event via existing `getEventById`, reads `join_code`, `logo_url`.
- Builds QR via `lib/domain/qrcode.ts` (pure, testable):
  - `buildQrSvg(url, logoUrl?): Promise<string>` — `qrcode.toString(url, {type:'svg', errorCorrectionLevel:'H'})`, then if `logoUrl`, splice centered `<image>` (fetched/base64-inlined) + white rounded-rect backing sized to ~20% of the SVG viewBox.
  - `buildQrPng(url, logoUrl?): Promise<Buffer>` — `qrcode.toBuffer(url, {type:'png', errorCorrectionLevel:'H', width: 1024})`, then if `logoUrl`, use `sharp` to composite the fetched logo (resized to ~20% width, white rounded-rect backing) centered via `sharp(...).composite([...])`.
- Response: sets `Content-Type` (`image/svg+xml` or `image/png`) and
  `Content-Disposition: attachment; filename="event-qr.{ext}"` so hitting
  the URL downloads directly.

**Settings UI:** new "QR Code" card in
`app/dj/[eventId]/(tabs)/settings/page.tsx`:
- Live preview: `<img src="/api/dj/{eventId}/qrcode?format=svg">`.
- Two download buttons/links: `?format=png` and `?format=svg`, plain
  `<a href=... download>` — no client JS needed, browser handles the save.
- No form/server action needed — this card is pure read/display, the
  existing route params (`eventId` from the page) are all it needs.

**Testing:** `lib/domain/qrcode.ts` gets unit tests (Vitest) covering: SVG
output is valid/parseable, logo splice only happens when `logoUrl` passed,
PNG buffer is non-empty and correct content-type-sniffable. Route-level
auth-gating covered by existing patterns used for other `app/dj/[eventId]`
routes (manual/e2e, not a new convention).

## What's Left to the Builder

- Exact SVG splice markup (viewBox math for centering the logo rect) —
  implementation detail, not a product decision.
- Whether the logo backing rect has rounded corners or square — cosmetic,
  builder's call, default to a small border-radius matching existing
  `components/ui` card styling.
- Error handling if `logo_url` points to an unreachable/deleted image —
  log and fall back to no-logo QR rather than failing the whole request.
