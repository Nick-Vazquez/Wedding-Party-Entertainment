# A5 all-night display: plan

Spec: `docs/superpowers/specs/2026-12-03-a5-all-night-display-design.md`

1. Domain (test first): scene selection and rotation, display commands, now-playing sources,
   branding fields, one leaderboard rule (revealed questions only) for DJ view and display.
2. Migrations: `0031` `display_state`, `0032` `sessions.finished_at` (trigger), `0033` display may
   read the queue snapshot when the source is Spotify.
3. `GET /api/display/[code]` returns one read-only snapshot of everything on screen. The display
   refetches it on Realtime events, reconnect, going online/visible and every 15 s, and keeps the
   last good one on failure. This also refreshes the DJ footer, which Realtime does not cover.
4. `/display/[code]`: scenes, local timer, wake lock, hidden cursor, full-screen button.
5. DJ "Live" tab (`PATCH /api/dj/[eventId]/display`), Spotify poll shared with the requests page,
   Display section in setup.
6. Verify: Vitest, lint, build, full Playwright on a throwaway Supabase (`epic-a5`, 556xx).

Deploy note: apply 0031-0033 before deploying the code.
