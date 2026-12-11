# DJ marketing site (mock) — design

## Intent
A real, public-facing page a DJ can point couples/clients to. It sells the *interactive guest
experience* the DJ is paying us for, framed by light DJ business info. Audience: prospective
couples and event clients, not DJs. Static mock content for now; a future site builder will let
DJs edit it.

## Goals
- Lead with "The night, through your guests' eyes": table finder, live trivia, song requests,
  big screen, recap.
- Feel modern and premium enough that a DJ would happily link it from their own site/Instagram.
- Content is data: every string comes from one typed `SiteContent` object, so a builder
  (or `dj_profiles`) can supply it later without touching section components.

## Non-goals
- No pricing/packages, no inquiry form, no backend. CTA goes to `booking_url`.
- No editor, no per-DJ DB lookup yet (only slug `demo` resolves).

## Anti-goals
- Reading like SaaS marketing aimed at DJs ("increase engagement", "dashboard").
- Requiring real photography to look good: visuals are CSS phone mockups of the actual
  guest screens.

## Approaches
1. **Route in this app, `app/site/[slug]`, content as typed data (chosen).** Reuses the stack,
   maps cleanly onto `dj_profiles` later, slug ready for per-DJ sites.
2. Standalone static HTML page — fastest to show, but throwaway; nothing carries to the builder.
3. Replace `/` with it — conflates the platform root with one DJ's site.

## Structure
- `lib/site/siteContent.ts` — `SiteContent` type (the builder's future schema).
- `lib/site/demoSite.ts` — demo DJ data; `getSiteContent(slug)`.
- `app/site/layout.tsx` — display font + dark `.site-theme` wrapper (overrides shadcn vars locally).
- `app/site/[slug]/page.tsx` — composes sections; `generateStaticParams` → `demo`.
- `components/site/*` — one pure server component per section, props = slice of `SiteContent`.

Section order: Header · Hero · GuestNight (lead feature) · NoApp strip · BeforeTheDay ·
AfterRecap · Testimonials · FAQ · ClosingCta · Footer ("Powered by").
