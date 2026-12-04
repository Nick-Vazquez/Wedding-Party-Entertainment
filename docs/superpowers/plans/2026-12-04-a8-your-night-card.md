# A8: "Your night" card — plan

Spec: [2026-12-03-a8-your-night-card-design.md](../specs/2026-12-03-a8-your-night-card-design.md)

1. `0051`: `song_requests.requester_voter_id`; `claim_song_request` takes the device ID and keeps the first one stored.
2. `lib/domain/yourNight.ts` (tests first): one pure function per app plus a fixed-order list of them.
3. `lib/db/yourNight.ts` loads each app's data for one guest.
4. `components/yourNight`: a server action (checks phase and recap pass itself) and a card that renders whatever lines it returns, refetching on Realtime events.
5. Placement: live hub and `EventRecap`; the private recap passes its slug.
6. vitest, `e2e/your-night.spec.ts`, lint, build, Playwright.
