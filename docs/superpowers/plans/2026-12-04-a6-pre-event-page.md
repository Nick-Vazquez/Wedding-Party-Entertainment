# A6: Pre-event landing page — plan

Spec: [2026-12-03-a6-pre-event-page-design.md](../specs/2026-12-03-a6-pre-event-page-design.md)

1. `lib/domain/eventPhase.ts`: `resolvePhase({ startsAt, override, now }) -> { phase, changesAt }` (tests first). Countdown/date formatting in `eventTime.ts`; `showsRequesterNames(branding, phase)` in `requester.ts`.
2. Branding fields: `phaseOverride`, `seatingPublished`, `preEventRequesterNames`.
3. `0035`: `song_requests.pre_event`. `POST /api/requests` sets it from the phase. DJ queues tag it.
4. `components/PhaseWatcher.tsx`: `router.refresh()` at `changesAt` (delay measured from the server's clock), on `events` updates, on (re)subscribe and when the tab becomes visible. Server pages stay the only place the phase is decided.
5. `/event` pre-event view; `/play` and `/find` notices; requests page and requests display take names visibility from the phase.
6. Setup pane "Guest pages" card.
7. `e2e/pre-event.spec.ts`; vitest, lint, build, Playwright.
