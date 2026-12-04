# A1: Link previews — plan

Spec: `docs/superpowers/specs/2026-12-03-a1-link-previews-design.md`

1. Domain (test first): `lib/domain/linkPreview.ts` — `CardFields`, `cardHash`, date/time
   formatting, description. A2 extends `CardFields`.
2. `lib/siteOrigin.ts`: `SITE_URL`, else Vercel production URL, else localhost.
3. `lib/og/logo.ts` (fetch + sharp) and `lib/og/card.tsx` (`ImageResponse`, rendered to a
   buffer so failures are catchable).
4. `GET /api/og/[code]`: fallbacks per spec; long cache only when `v` matches and nothing failed.
5. Metadata: `app/guestMetadata.ts`; `generateMetadata` on event and find; noindex on all
   guest pages.
6. Verify: Vitest, lint, build, Playwright against a throwaway Supabase (`epic-a1`, 551xx).

No migration. The logo is fetched only from this project's public storage, because the route is
anonymous and `logo_url` is DJ-writable.
