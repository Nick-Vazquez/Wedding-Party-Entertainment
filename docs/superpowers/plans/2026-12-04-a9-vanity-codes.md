# A9 vanity codes: plan

Spec: `docs/superpowers/specs/2026-12-03-a9-vanity-codes-design.md`. Migration `0044`.

1. `event_join_codes (code pk, event_id, is_current, created_at)`, backfilled. `events.join_code` stays as the
   current code. A trigger on `events` records every code, so all insert paths are covered, and enforces the
   format and the 5-code limit on changes. Public read; no API writes.
2. Domain (test first): normalise, validate, blocked list, status of a requested code.
3. `getEventByJoinCode` resolves any code and returns the current and original ones. `createEvent` retries on a
   collision.
4. Every guest link, QR and preview uses the current code. Legacy (pre-A4) device keys only ever existed under
   the original code, so client components get that one as `eventCode`.
5. Settings: join code card with inline availability (`GET /api/dj/[eventId]/join-code`).
6. Verify: Vitest, lint, build, Playwright on a throwaway Supabase (`epic-a9`, 559xx).
