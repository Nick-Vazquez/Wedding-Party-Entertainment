# A4b table majority: plan

Spec: `docs/superpowers/specs/2026-12-03-a4b-table-majority-design.md`

1. Domain (test first): `tableAnswers.ts` (votes to one answer per table and question).
2. Migration `0028_answer_votes`: new table (public read only), `cast_answer_vote()` as the sole
   write path (checks current/unrevealed, table, choice range; locks the session row against a
   concurrent reveal), Realtime publication, drop `answers`.
3. API: `POST /api/answers` casts a vote; `GET /api/sessions/[id]/answers` returns computed table
   answers; `GET /api/sessions/[id]/votes` returns one table's votes plus the caller's own.
4. Clients refetch on `answer_votes` changes, coalesced. `/play` logic in `useTableVotes`: split,
   table answer, changeable pick, vote follows the effective table (Change, or reseat on reload).
5. Verify: Vitest, lint, build, Playwright on a throwaway Supabase (`epic-a4b`, 555xx).

Deploy note: 0028 drops `answers`, so apply migrations and deploy code together.
