# QR Code Generator for Event Link Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a DJ download a branded (logo-centered) PNG/SVG QR code from event settings that encodes the public guest landing page URL.

**Architecture:** A pure domain module (`lib/domain/qrcode.ts`) builds QR SVG strings / PNG buffers via `qrcode`, optionally compositing a center logo (`sharp` for PNG, string-splice for SVG). A DJ-gated API route serves those as downloadable files. A minimal settings-page card previews the QR and lets the DJ upload a logo. This ticket also adds the `events.logo_url` column and its storage bucket, since no other feature has added them yet.

**Tech Stack:** Next.js 16 App Router, Supabase (Postgres + Storage), `qrcode` (new dep), `sharp` (new dep), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-03-qr-code-generator-design.md`

## Global Constraints

- No new env var for the base URL — derive origin from the incoming request (`new URL(request.url).origin`).
- QR error-correction level is always `H` (high) so a center logo stays scannable.
- Logo overlay sized to ~20% of the QR's width/viewBox.
- The API route must pin `export const runtime = 'nodejs'` explicitly (don't rely on default) since `sharp` requires Node, not Edge.
- `events.logo_url` is nullable; absence of a logo must never break QR generation — it just renders without one.
- This ticket's logo upload UI is intentionally minimal (plain file input, no cropping/preview polish) — the full event-header settings experience is separate, later work.

## Review Focus

- Guest/public request to the QR route (no session) should be rejected the same way an unowned-event request is — only the owning DJ can generate the QR for their event.
- An event with `logo_url = null` must produce a correct, valid QR with no logo artifact, not an error.
- A `logo_url` that 404s or times out when fetched must degrade to a no-logo QR (logged), not fail the whole request.
- An unsupported/garbage `format` query value (not `png` or `svg`) must not crash the route — reject with 400 or fall back to the documented default (`svg`).
- A malicious or oversized logo upload (wrong mime type, >size cap) must be rejected before it reaches storage, mirroring the existing floorplan upload guard.

---

## Task 1: Logo storage — migration + storage helper

**Files:**
- Create: `supabase/migrations/0013_event_logo.sql`
- Create: `lib/storage/eventLogos.ts`
- Modify: `lib/db/events.ts`

**Interfaces:**
- Produces: `uploadEventLogo(file: File, userId: string): Promise<string>` (public URL)
- Produces: `updateEventLogoUrl(eventId: string, logoUrl: string): Promise<void>` in `lib/db/events.ts`
- Produces: `getEventById` now also returns `logoUrl: string | null`

- [ ] **Step 1: Write migration `supabase/migrations/0013_event_logo.sql`**

```sql
alter table events add column logo_url text;

insert into storage.buckets (id, name, public, allowed_mime_types)
values ('event-logos', 'event-logos', true, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "public reads event logos" on storage.objects
  for select using (bucket_id = 'event-logos');

create policy "authenticated uploads event logos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'event-logos' and (storage.foldername(name))[1] = (auth.uid())::text);

create policy "authenticated replaces event logos" on storage.objects
  for update to authenticated
  using (bucket_id = 'event-logos' and (storage.foldername(name))[1] = (auth.uid())::text)
  with check (bucket_id = 'event-logos' and (storage.foldername(name))[1] = (auth.uid())::text);
```

SVG is deliberately excluded from `allowed_mime_types` (floorplans bucket precedent only allows png/jpeg/webp too) — an uploaded SVG logo later gets embedded into the QR's own output, and keeping bitmap-only avoids any SVG-script-injection question entirely rather than having to reason about it.

- [ ] **Step 2: Apply the migration locally**

Run: `npx supabase migration up` (or the project's existing local-DB apply command — follow whatever `supabase/migrations/0012...` used)
Expected: migration applies with no errors; `events` table has a `logo_url` column.

- [ ] **Step 3: Write `lib/storage/eventLogos.ts`**

```ts
export async function uploadEventLogo(file: File, userId: string): Promise<string> {
  // mirrors uploadFloorplan in lib/storage/floorplans.ts exactly, but
  // bucket 'event-logos' instead of 'floorplans'
}
```

- [ ] **Step 4: Add `updateEventLogoUrl` and extend `getEventById` in `lib/db/events.ts`**

```ts
export async function updateEventLogoUrl(eventId: string, logoUrl: string): Promise<void> {
  // supabase.from('events').update({ logo_url: logoUrl }).eq('id', eventId); throw on error
}
```

Extend the existing `getEventById` query's `.select(...)` to include `logo_url`, and its return object to include `logoUrl: data.logo_url as string | null`.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0013_event_logo.sql lib/storage/eventLogos.ts lib/db/events.ts
git commit -m "feat: add event logo storage bucket and column"
```

---

## Task 2: QR domain logic

**Files:**
- Create: `lib/domain/qrcode.ts`
- Test: `lib/domain/qrcode.test.ts`
- Modify: `package.json` (add `qrcode`, `sharp`, `@types/qrcode`)

**Interfaces:**
- Consumes: nothing from Task 1 (pure functions — caller passes a `logoUrl` string or `undefined`, this module doesn't know about events/DB).
- Produces: `buildQrSvg(url: string, logoUrl?: string): Promise<string>`, `buildQrPng(url: string, logoUrl?: string): Promise<Buffer>`. Task 3's route calls these directly.

- [ ] **Step 1: Add dependencies**

Run: `npm install qrcode sharp && npm install -D @types/qrcode`

- [ ] **Step 2: Write failing tests**

```ts
import { describe, it, expect } from 'vitest'
import { buildQrSvg, buildQrPng } from './qrcode'

describe('buildQrSvg', () => {
  it('returns a parseable SVG string with no logo markup when logoUrl is omitted', async () => {
    const svg = await buildQrSvg('https://example.test/event/ABC123')
    expect(svg).toMatch(/^<svg/)
    expect(svg).not.toContain('<image')
  })

  it('embeds a centered <image> element when logoUrl is provided', async () => {
    const svg = await buildQrSvg('https://example.test/event/ABC123', 'data:image/png;base64,AAAA')
    expect(svg).toContain('<image')
  })

  it('falls back to a no-logo SVG when logoUrl is unreachable, instead of throwing', async () => {
    const svg = await buildQrSvg('https://example.test/event/ABC123', 'https://example.invalid/missing.png')
    expect(svg).toMatch(/^<svg/)
    expect(svg).not.toContain('<image')
  })
})

describe('buildQrPng', () => {
  it('returns a non-empty PNG buffer with no logo', async () => {
    const png = await buildQrPng('https://example.test/event/ABC123')
    expect(png.length).toBeGreaterThan(0)
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a') // PNG magic bytes
  })

  it('returns a larger, still-valid PNG buffer when a logo is composited', async () => {
    const tinyPngDataUri = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
    const png = await buildQrPng('https://example.test/event/ABC123', tinyPngDataUri)
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  })

  it('falls back to a no-logo PNG when logoUrl is unreachable, instead of throwing', async () => {
    const png = await buildQrPng('https://example.test/event/ABC123', 'https://example.invalid/missing.png')
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  })
})
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run lib/domain/qrcode.test.ts`
Expected: FAIL — `qrcode.ts` doesn't exist yet.

- [ ] **Step 4: Implement `lib/domain/qrcode.ts`**

- `buildQrSvg`: `QRCode.toString(url, { type: 'svg', errorCorrectionLevel: 'H' })`. If `logoUrl` given, fetch it (if it's already a `data:` URI, use as-is; otherwise `fetch` + base64-encode it into a `data:` URI — wrap the fetch in try/catch, on failure skip the logo silently), then splice a centered white `<rect>` + `<image>` pair into the SVG string at ~20% of its viewBox dimensions before the closing `</svg>`.
- `buildQrPng`: `QRCode.toBuffer(url, { type: 'png', errorCorrectionLevel: 'H', width: 1024 })`. If `logoUrl` given, resolve it to a `Buffer` (fetch + `Buffer.from(await res.arrayBuffer())`, wrapped in try/catch — on any failure, skip compositing and return the plain QR buffer), resize it with `sharp` to ~20% of 1024px with a white rounded-rect background, then `sharp(qrBuffer).composite([{ input: logoBuffer, gravity: 'center' }]).png().toBuffer()`.
- Both functions: a `logoUrl` fetch/compositing failure must never throw past this module — catch it, `console.error`, and return the plain (no-logo) QR instead, per Global Constraints.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run lib/domain/qrcode.test.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json lib/domain/qrcode.ts lib/domain/qrcode.test.ts
git commit -m "feat: add QR code generation domain logic"
```

---

## Task 3: QR download API route

**Files:**
- Create: `app/api/dj/[eventId]/qrcode/route.ts`

**Interfaces:**
- Consumes: `getEventById(eventId)` (Task 1, now returns `logoUrl`), `buildQrSvg`/`buildQrPng` (Task 2), `createClient` from `@/lib/supabase/serverClient`.
- Produces: `GET /api/dj/[eventId]/qrcode?format=png|svg` — binary file response. Task 4's settings card links directly to this URL; no exported function.

- [ ] **Step 1: Write `app/api/dj/[eventId]/qrcode/route.ts`**

```ts
import { getEventById } from '@/lib/db/events'
import { buildQrSvg, buildQrPng } from '@/lib/domain/qrcode'
import { createClient } from '@/lib/supabase/serverClient'

export const runtime = 'nodejs'

export async function GET(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const format = new URL(request.url).searchParams.get('format') ?? 'svg'
  if (format !== 'svg' && format !== 'png') {
    return Response.json({ error: 'INVALID_FORMAT' }, { status: 400 })
  }

  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return Response.json({ error: 'UNAUTHENTICATED' }, { status: 401 })

  const event = await getEventById(eventId)
  if (!event || event.djUserId !== userData.user.id) {
    return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  }

  const origin = new URL(request.url).origin
  const targetUrl = `${origin}/event/${event.joinCode}`

  if (format === 'svg') {
    const svg = await buildQrSvg(targetUrl, event.logoUrl ?? undefined)
    return new Response(svg, {
      headers: {
        'Content-Type': 'image/svg+xml',
        'Content-Disposition': 'attachment; filename="event-qr.svg"',
      },
    })
  }

  const png = await buildQrPng(targetUrl, event.logoUrl ?? undefined)
  return new Response(png, {
    headers: {
      'Content-Type': 'image/png',
      'Content-Disposition': 'attachment; filename="event-qr.png"',
    },
  })
}
```

This follows the inline auth-check pattern already used in `app/api/dj/[eventId]/trivia/questions/route.ts` (401/404 `Response.json`, no `redirect()`) rather than the page-oriented `requireDjOwnedEvent` helper, since a route handler returning a binary file can't use a redirect-based guard.

- [ ] **Step 2: Manually verify auth gating and both formats**

Run the dev server, then with a logged-in DJ session cookie:
- `curl -I "http://localhost:3000/api/dj/<eventId>/qrcode?format=svg"` → expect `200`, `Content-Type: image/svg+xml`.
- `curl -I "http://localhost:3000/api/dj/<eventId>/qrcode?format=png"` → expect `200`, `Content-Type: image/png`.
- Same requests with no session cookie → expect `401`.
- Same requests with a different DJ's event id → expect `404`.
- `curl -I "http://localhost:3000/api/dj/<eventId>/qrcode?format=bogus"` → expect `400`.

Expected: all five match.

- [ ] **Step 3: Commit**

```bash
git add app/api/dj/[eventId]/qrcode/route.ts
git commit -m "feat: add DJ-gated QR code download route"
```

---

## Task 4: Settings UI — QR Code card

**Files:**
- Modify: `app/dj/[eventId]/(tabs)/settings/page.tsx`

**Interfaces:**
- Consumes: `uploadEventLogo` (Task 1), `updateEventLogoUrl` (Task 1), `event.logoUrl` from `getEventById`/`requireDjOwnedEvent` (Task 1), the route from Task 3 (via plain `<a>`/`<img>` URLs, no function import).

- [ ] **Step 1: Add a "QR Code" `Card` to the settings page**

Following the existing card pattern in this file (see the "Tables" card for the upload-form shape):

```tsx
<Card>
  <CardHeader>
    <CardTitle>QR Code</CardTitle>
  </CardHeader>
  <CardContent className="flex flex-col gap-3">
    {saved === 'logo' && (
      <Alert><AlertDescription>Saved.</AlertDescription></Alert>
    )}
    <img src={`/api/dj/${eventId}/qrcode?format=svg`} alt="Event QR code" width={200} height={200} />
    <div className="flex gap-2">
      <a href={`/api/dj/${eventId}/qrcode?format=png`} download>
        <Button type="button" variant="outline">Download PNG</Button>
      </a>
      <a href={`/api/dj/${eventId}/qrcode?format=svg`} download>
        <Button type="button" variant="outline">Download SVG</Button>
      </a>
    </div>
    {event.logoUrl && <img src={event.logoUrl} alt="Event logo" width={80} />}
    <form action={uploadLogoAction} className="flex items-center gap-2">
      <Input type="file" name="file" accept="image/png,image/jpeg,image/webp" required className="h-auto" />
      <Button type="submit" variant="outline">Upload logo</Button>
    </form>
  </CardContent>
</Card>
```

`event` here is the `{ event }` destructured from `requireDjOwnedEvent(eventId)` at the top of the page — it already carries `logoUrl` after Task 1's `getEventById` change.

- [ ] **Step 2: Add the `uploadLogoAction` server action**

In the same file, alongside the existing `uploadFloorplanAction`:

```tsx
async function uploadLogoAction(formData: FormData) {
  'use server'
  const file = formData.get('file')
  if (!(file instanceof File) || file.size === 0) {
    throw new Error('Please choose a logo image to upload.')
  }
  const MAX_LOGO_BYTES = 4 * 1024 * 1024
  if (file.size > MAX_LOGO_BYTES) {
    throw new Error('Logo image is too large (max 4MB).')
  }
  const url = await uploadEventLogo(file, userId)
  await updateEventLogoUrl(eventId, url)
  redirect(`/dj/${eventId}/settings?saved=logo`)
}
```

- [ ] **Step 3: Add the two new imports**

```ts
import { uploadEventLogo } from '@/lib/storage/eventLogos'
import { updateEventLogoUrl } from '@/lib/db/events'
```

- [ ] **Step 4: Manually verify in the browser**

Run the dev server, open `/dj/<eventId>/settings`:
- QR image renders (no logo yet) — scan it with a phone camera, confirm it opens the event's guest landing page.
- Upload a small PNG logo — page redirects with "Saved.", the logo preview appears, and the QR image (re-requested fresh, no cache) now shows the logo centered.
- Scan the logo QR again — confirm it still opens the correct landing page (error-correction held up).

Expected: all three confirmed by hand.

- [ ] **Step 5: Commit**

```bash
git add app/dj/[eventId]/\(tabs\)/settings/page.tsx
git commit -m "feat: add QR code card to event settings"
```
