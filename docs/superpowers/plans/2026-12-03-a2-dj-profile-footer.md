# A2 DJ profile and footer: plan

Spec: `docs/superpowers/specs/2026-12-03-a2-dj-profile-footer-design.md`

1. Domain (test first): `djProfile.ts` (URL and handle validation, `buildDjFooter`),
   `branding.showDjFooter`, `EventConfig.djFooter`, `toCardFields` + `djName` in the card hash.
2. Migration `0025_dj_profiles`: owner writes, public reads.
3. Data: `lib/db/djProfiles`; `getEventByJoinCode` reads the profile; `updateEventBranding` merges.
4. UI: `/dj/account`, setup pane toggle, `components/DjFooter` on guest and display pages, card line.
5. Verify: Vitest, lint (no new problems), build, Playwright on a throwaway Supabase
   (`epic-a2`, 552xx).

The profile is DJ-writable straight through PostgREST, so `buildDjFooter` re-validates the booking
URL and handle on read. DJ logos reuse the `event-logos` bucket under the DJ's own folder.

Deploy note: apply 0025 before or with the code; guest pages query `dj_profiles`.
