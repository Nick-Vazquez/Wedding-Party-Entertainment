# Deploy pipeline design

## Intent
Merging a PR to `main` ships to prod without running commands from a laptop.
A schema change must never be left behind, and the app must not go live before
the schema it needs.

## Goals
- Push to `main`: E2E, then `supabase db push`, then Vercel prod deploy.
- Deploy only what needs it.
- Manual trigger to redeploy everything.

## Non-goals
Staging, approval gate, canary or error-rate monitoring, automatic rollback,
`supabase config push` (never: `config.jsonc` holds 127.0.0.1 auth URLs).

## Approaches
- **A. One `deploy.yml` on push to `main`, calling `e2e.yml` as a reusable
  workflow. Picked:** ordering is explicit and visible in one run.
- B. `workflow_run` after E2E: split runs, manual commit pinning, cancelled
  E2E runs silently skip deploys.
- C. Vercel Git auto-deploy plus a migration-only job: app and migration race.

## Design
`e2e.yml`: add `workflow_call`, remove its `push` trigger, cancel in progress
only for pull requests.

`deploy.yml`, on push to `main` and `workflow_dispatch`:

1. `e2e`: calls `e2e.yml`.
2. `changes`: diffs this commit against the head commit of the last successful
   `deploy.yml` run (GitHub API, `actions: read`). Vercel is skipped only if
   every changed file is under `supabase/` or `docs/`, is Markdown, or is a
   test. No previous run, unreachable commit, or manual trigger: deploy.
3. `migrate`: always links the project and runs `supabase db push`
   non-interactively. A no-op when nothing is pending.
4. `vercel`: `vercel pull`, `vercel build --prod`,
   `vercel deploy --prebuilt --prod`. Runs only after `migrate` succeeds.

- Concurrency: one deploy at a time, `cancel-in-progress: false`. A newer
  pending run may replace an older pending one; the diff base covers it.
- Vercel Git auto-deploy is disabled in `vercel.json`.
- Secrets: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `VERCEL_TOKEN`,
  `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`. Project ref `ppljmvykiwayhzpcopvg`.
- Failure: the run stops. Fix forward. Vercel instant rollback is safe only if
  the old code still works with the new schema.

## Constraints
- Old code runs against the new schema between `migrate` and `vercel`, and
  stays that way if `vercel` fails. Destructive changes need two releases.
- `NEXT_PUBLIC_*` variables must not be marked Sensitive in Vercel, or
  `vercel pull` cannot supply them to the CI build.
- Do not re-run an old deploy run: it would ship old code.

## Left to the builder
CLI version pins (CI uses Supabase CLI 3.4.0), exact flags, and whether the
change filter is a tested script or inline shell.
