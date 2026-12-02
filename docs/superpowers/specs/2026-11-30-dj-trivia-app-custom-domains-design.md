# Custom Domains — Design Spec (Follow-up to DJ Live Trivia App v1)

## Context

Builds on `docs/superpowers/specs/2026-11-30-dj-trivia-app-design.md` and its
implementation plan. v1 ships with a single shared domain; every event is
reached via `/play/[joinCode]`, `/display/[joinCode]`, and the DJ dashboard
at `/dj`. This spec adds the ability for a DJ to point their own domain (or
subdomain) at the app, branded to their account, plus a management UI for
them to do it themselves. Covers the wedding-domain use case as an instance
of the same mechanism (one DJ account, one domain).

## Intent / why

- DJs want their own domain in front of guests instead of a shared platform
  URL — it reads as "their" product/brand, not a third-party tool.
- Supports the single-DJ wedding use case directly: a personal domain fronts
  one DJ's events without any special-casing.

## Goals

- A DJ can add a custom domain to their account via the `/dj` portal, get
  clear DNS instructions, and see verification status.
- Visiting that domain's root shows a generic (non-customizable) promo page
  for the trivia platform, with a code-entry field.
- A code entered on that domain is validated only against events owned by
  the domain's DJ account — not against any DJ's events platform-wide.
- QR codes continue to deep-link straight to `/play/[joinCode]` and
  `/display/[joinCode]` on the custom domain, bypassing the promo page.
- Hosting/SSL handled via Vercel's domain API — no manual certificate work.

## Non-goals

- Per-DJ customization of the promo page (copy, branding, colors). Explicitly
  out of scope per this conversation.
- Multiple DJ accounts sharing one domain, or one DJ's domain surfacing
  another DJ's events.
- Domain-level analytics, custom email, or anything beyond routing + promo +
  code entry.

## Anti-goals

- Don't make the shared platform domain (`/play`, `/display`, `/dj`) depend
  on custom-domain resolution existing — it must keep working identically
  with zero domains configured.
- Don't add an edge-cache/config layer (e.g. Vercel Edge Config) for domain
  lookups. At wedding/event scale, a direct Supabase query per request in
  middleware is simple and fast enough, and keeps the single-vendor
  (Supabase) property the v1 spec already committed to.

## Constraints

- Must layer onto the existing Next.js (App Router) + Supabase stack from
  v1 — no new backend services.
- Hosting on Vercel (assumed from v1's Next.js choice); custom domain
  verification/SSL goes through Vercel's Domains API.
- This feature is commercial use (DJs as paying customers), which Vercel's
  Hobby plan ToS prohibits regardless of domain-count headroom (Hobby
  supports up to 50 domains/project technically, but that's not the gate).
  **Vercel Pro is an assumed cost of this feature**, not optional. Supabase's
  free tier has no such commercial-use restriction, so no forced upgrade
  there — though its resource caps (500MB DB, 50k MAU, auto-pause after a
  week idle) still apply regardless of this feature.
- Domain removal via the portal also deregisters the domain from Vercel
  (not just the `domains` table row) — a verified domain left dangling on
  the Vercel project after a DJ's own registration lapses is a takeover
  risk for whoever controls that hostname next.
- Cap of 3 domains per DJ account, to prevent one account's add-domain
  calls from eating into the project's shared Vercel API rate limits
  (domain addition/verification/removal are each rate-limited per team by
  Vercel, not just per project).
- DJ auth already exists (Supabase Auth, magic link) — domain management is
  a new authenticated section under `/dj`, not a new auth system.

## Approaches considered

1. **`domains` table keyed to `dj_user_id` (chosen).** New table:
   `id, dj_user_id, hostname, vercel_domain_id, status, created_at`. Supports
   multiple domains per DJ, tracks Vercel's pending→verified lifecycle so the
   portal can render real status, and keeps domain data out of `events`
   entirely (matches the confirmed DJ-level, not event-level, scope).
2. **Column on the DJ's Supabase auth user (`user_metadata.domain`).**
   Simpler schema, but caps a DJ at one domain and has nowhere clean to store
   per-domain verification state — rejected.
3. **Column on `events`.** Rejected earlier in this conversation — domain
   scope is per-DJ-account, not per-event.

Chosen: **1**. It's the only option that cleanly models Vercel's domain
verification lifecycle and doesn't foreclose a DJ registering more than one
domain later.

For resolution mechanism, chose a direct Supabase lookup in Next.js
middleware over an edge-cache layer — see Anti-goals.

## Data model additions

- `domains` (id, dj_user_id references auth.users(id), hostname text unique,
  vercel_domain_id text, status text check in ('pending', 'verified',
  'failed'), created_at)
- RLS: DJ manages own domains (`dj_user_id = auth.uid()`); no public read
  needed — domain resolution happens server-side in middleware using the
  service role, not the anon client.

## Request flow

1. Request arrives at any hostname. `middleware.ts` reads `Host` header.
2. If `Host` matches the platform's own domain (env-configured), skip
   resolution entirely — existing v1 routing applies unchanged.
3. Otherwise, query `domains` for a `verified` row matching `hostname`.
   - No match → render a generic "domain not configured" page (not a 500).
   - Match → resolve `dj_user_id`, and:
     - If the request path is `/play/[joinCode]` or `/display/[joinCode]`,
       pass through unchanged (QR deep links work regardless of DJ scoping,
       since the join code already uniquely identifies the event — but see
       Edge cases for cross-DJ code entry).
     - If the request path is `/` (root), rewrite internally to the promo
       page, passing the resolved `dj_user_id` (e.g. `/landing?dj=<id>` or a
       request header) so the code-entry form can scope its lookup.
4. Code-entry form submits to a server action that looks up the event by
   join code **and** `dj_user_id` match. Wrong-DJ code (valid code, but
   belongs to a different DJ's event) renders the same "not found" message
   as an invalid code — no information leak about which DJ owns which code.

## Status

Design is settled and intentionally not being scheduled yet — this feature
is deferred until well after v1 ships. Keeping the design on file now so
later work can build toward the right end state instead of bolting domains
on ad hoc. Verification is manual-only for this design (DJ clicks "Check
status"); a periodic re-check or webhook was considered and explicitly
deferred further, not ruled in.

## DJ portal (new `/dj` section)

- New page: `/dj/domains`.
  - List existing domains with status (`pending` / `verified` / `failed`).
  - "Add domain" form → calls Vercel Domains API to register, stores the
    returned `vercel_domain_id` with `status: 'pending'`, shows DNS
    instructions (CNAME or A record depending on whether it's a subdomain or
    apex).
  - "Check status" action re-polls Vercel's verification endpoint and
    updates `status` accordingly.

## Edge cases

- QR code for `/play/[joinCode]` opened on a domain belonging to a
  **different** DJ than the one who owns that event: still resolves
  correctly, since `/play`/`/display` routes aren't DJ-scoped — they're
  looked up by join code alone, same as v1. Only the **root promo page's
  code-entry field** is DJ-scoped. This is intentional: a QR code is already
  a direct pointer to one event; the scoping only matters for the "type a
  code" fallback path, to stop one DJ's domain from being usable to look up
  a competitor's event by code-guessing.
- Domain added but DNS never configured: `status` stays `pending`
  indefinitely; portal must make this state obvious, not silently stuck.
- Domain removed from a DJ's account while guests still have it bookmarked:
  out of scope for v1 of this feature — falls through to "domain not
  configured" page, acceptable.

## What's left to the builder

- Exact Vercel Domains API call shapes (add domain, check verification) —
  implementer should pull current Vercel API reference at build time rather
  than hardcode payload shapes here, since API surface may have moved.
- Exact copy/layout of the generic promo page and the "domain not
  configured" page.
- Whether middleware's Supabase query uses the service-role key directly or
  a dedicated lightweight RPC — implementation detail, not a design
  decision.
