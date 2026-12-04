# Deploy Pipeline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Merging a PR to `main` runs E2E, pushes Supabase migrations and deploys to Vercel prod.

**Architecture:** One `deploy.yml` calls `e2e.yml` as a reusable workflow, then runs `changes`, `migrate` and `vercel` jobs in order. A dependency-free Node script decides whether Vercel needs a deploy.

**Tech Stack:** GitHub Actions, Supabase CLI 3.4.0, Vercel CLI 68.6.0, Node 22, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-04-deploy-pipeline-design.md`

## Global Constraints

- Never run `supabase config push`.
- Supabase project ref `ppljmvykiwayhzpcopvg`; Supabase CLI `3.4.0`; Vercel CLI `68.6.0`; Node from `.nvmrc`.
- Secrets: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`.
- One deploy at a time, `cancel-in-progress: false`.
- No staging, approval gate, monitoring or automatic rollback.

## Review Focus

- Manual dispatch from a non-`main` branch: nothing deploys (Task 2, job guard).
- App file renamed into `docs/`: still deploys (Task 2, `--no-renames`).
- Look-alike paths (`lib/supabase/x.ts`, `app/docs/page.tsx`, `lib/test.ts`): deploy (Task 1).
- `supabase db push` also writes Vault secrets from config: must pass `--skip-vault` (Task 2).
- Diff base missing or not an ancestor of `HEAD`: deploy (Task 2).

---

### Task 1: Change filter

**Files:**
- Create: `scripts/needsVercelDeploy.mjs`
- Test: `scripts/needsVercelDeploy.test.ts`

**Interfaces:**
- Produces: `export function needsVercelDeploy(files: string[]): boolean`. Run as a script, it reads newline-separated paths on stdin and prints `true` or `false`.

- [ ] **Step 1: Write the failing test**

```ts
import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { needsVercelDeploy } from './needsVercelDeploy.mjs'

describe('needsVercelDeploy', () => {
  it.each([
    'supabase/migrations/0035_x.sql',
    'docs/superpowers/plans/x.md',
    'README.md',
    'lib/foo.test.ts',
    'components/Foo.test.tsx',
    'e2e/dj.spec.ts',
  ])('skips %s', (file) => {
    expect(needsVercelDeploy([file])).toBe(false)
  })

  it.each([
    'lib/supabase/serverClient.ts',
    'app/docs/page.tsx',
    'lib/test.ts',
    'package-lock.json',
    'vercel.json',
    '.github/workflows/deploy.yml',
  ])('deploys for %s', (file) => {
    expect(needsVercelDeploy([file])).toBe(true)
  })

  it('deploys when any one file needs it', () => {
    expect(needsVercelDeploy(['README.md', 'app/page.tsx'])).toBe(true)
  })

  it('skips an empty change set', () => {
    expect(needsVercelDeploy([])).toBe(false)
  })

  it('works as a stdin script', () => {
    const run = (input: string) =>
      execFileSync('node', ['scripts/needsVercelDeploy.mjs'], { input }).toString().trim()
    expect(run('README.md\n')).toBe('false')
    expect(run('README.md\napp/page.tsx\n')).toBe('true')
  })
})
```

- [ ] **Step 2: Verify it fails**

Run: `npx vitest run scripts/needsVercelDeploy.test.ts`
Expected: FAIL, cannot resolve `./needsVercelDeploy.mjs`

- [ ] **Step 3: Implement `needsVercelDeploy` in `scripts/needsVercelDeploy.mjs`**

A file is skippable if it starts with `supabase/`, `docs/` or `e2e/`, ends in `.md`, or matches `.test.ts(x)`. Anything else deploys. Add a JSDoc type so the TS test type-checks. Run the stdin path only when the module is the entry point; ignore blank lines.

- [ ] **Step 4: Verify it passes**

Run: `npx vitest run scripts/needsVercelDeploy.test.ts && npx tsc --noEmit`
Expected: all tests PASS, no new type errors

- [ ] **Step 5: Commit** both files: `ci: add Vercel change filter`

---

### Task 2: Workflows

**Files:**
- Modify: `.github/workflows/e2e.yml` (`on`, `concurrency` only)
- Create: `.github/workflows/deploy.yml`
- Create: `vercel.json`

**Interfaces:**
- Consumes: `node scripts/needsVercelDeploy.mjs` (stdin paths, prints `true`/`false`).

- [ ] **Step 1: Edit `e2e.yml`**

```yaml
on:
  pull_request:
  workflow_call:

concurrency:
  group: e2e-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}
```

- [ ] **Step 2: Create `deploy.yml`**

Workflow level:

```yaml
name: Deploy
on:
  push:
    branches: [main]
  workflow_dispatch:
concurrency:
  group: deploy-prod
  cancel-in-progress: false
permissions:
  contents: read
  actions: read
```

Jobs, each with `timeout-minutes: 15` except the reusable call:

- `e2e`: `if: github.ref == 'refs/heads/main'`, `uses: ./.github/workflows/e2e.yml`. The other jobs chain from it, so the guard covers them.
- `changes`: `needs: e2e`; checkout with `fetch-depth: 0`; output `vercel`.
- `migrate`: `needs: changes`; checkout, `supabase/setup-cli@v1` with `version: 3.4.0`; job env holds the two Supabase secrets.
- `vercel`: `needs: [changes, migrate]`, `if: needs.changes.outputs.vercel == 'true'`; checkout, `setup-node` with `node-version-file: .nvmrc` and `cache: npm`, `npm ci`, `npm i -g vercel@68.6.0`; job env holds the three Vercel secrets.

The `changes` decision (`id: filter`, env `GH_TOKEN: ${{ github.token }}`):

```bash
set -euo pipefail
deploy=true
if [ "$GITHUB_EVENT_NAME" != "workflow_dispatch" ]; then
  base=$(gh api "repos/$GITHUB_REPOSITORY/actions/workflows/deploy.yml/runs?branch=main&status=success&per_page=1" \
    --jq '.workflow_runs[0].head_sha // empty')
  if [ -n "$base" ] && git merge-base --is-ancestor "$base" HEAD; then
    deploy=$(git diff --name-only --no-renames "$base" HEAD | node scripts/needsVercelDeploy.mjs)
  fi
fi
echo "vercel=$deploy" >> "$GITHUB_OUTPUT"
```

`migrate` commands:

```bash
supabase link --project-ref ppljmvykiwayhzpcopvg
supabase db push --remote --password "$SUPABASE_DB_PASSWORD" --skip-vault --yes
```

`vercel` commands:

```bash
vercel pull --yes --environment=production --token="$VERCEL_TOKEN"
vercel build --prod --token="$VERCEL_TOKEN"
vercel deploy --prebuilt --prod --token="$VERCEL_TOKEN"
```

- [ ] **Step 3: Create `vercel.json`**

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "git": { "deploymentEnabled": false }
}
```

Confirm the key against current Vercel docs (`git.deploymentEnabled`) before committing.

- [ ] **Step 4: Lint the workflows**

Run: `docker run --rm -v "$PWD:/repo" -w /repo rhysd/actionlint:latest`
Expected: exit 0, no output

- [ ] **Step 5: Commit** the three files: `ci: deploy to prod on merge to main`

---

### Task 3: Go live (human steps)

Merging the PR triggers the first deploy, so finish steps 1 and 2 first.

- [ ] **Step 1:** Add the five secrets under repo Settings, Secrets and variables, Actions. `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` are `orgId` and `projectId` in `.vercel/project.json` of the main checkout.
- [ ] **Step 2:** In Vercel, confirm no `NEXT_PUBLIC_*` variable is marked Sensitive.
- [ ] **Step 3:** Open the PR. Expected: `E2E Tests` runs; `Deploy` does not.
- [ ] **Step 4:** Merge. Expected: `Deploy` runs `e2e`, `changes` (`vercel=true`, no earlier run), `migrate` ("Remote database is up to date" or equivalent), `vercel`. Vercel shows one new prod deployment, not two.
- [ ] **Step 5:** Open the prod URL and sign in as DJ.
