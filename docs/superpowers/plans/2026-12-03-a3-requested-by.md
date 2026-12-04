# A3: "Requested by" and per-person votes: plan

Spec: `docs/superpowers/specs/2026-12-03-a3-requested-by-design.md`

1. Domain (test first): `requester.ts` (name normalizing, API payload, claim rule), `uuid.ts`,
   `requestRanking.ts` (count distinct voters), `ensureVoterId` added to A4's
   `guestIdentity.ts` (and `useVoterId` to `useDeviceState.ts`), `branding.showRequesterNames`.
2. Migrations: `0019_song_request_requester` (columns + `claim_song_request`, since guests have
   no update policy), `0020_request_votes_by_voter` (deletes table votes).
3. API: `POST /api/requests` takes `voterId` and `requester`; upvotes get their own
   `POST /api/requests/[requestId]/vote`, so they can never claim.
4. Data: one `loadRankedRequests` for server pages and Realtime refetches. Votes are embedded
   in the request rows so per-person votes don't hit PostgREST's 1000-row cap.
5. UI: no table picker; name line on the request page; "requested by" in the DJ queue, and on
   guest list and display when the setup toggle is on (applies live).
6. Verify: Vitest, lint (no new problems), build, e2e against a throwaway Supabase.

Deploy note: 0020 drops `request_votes.table_id`, so apply migrations and deploy code together.
