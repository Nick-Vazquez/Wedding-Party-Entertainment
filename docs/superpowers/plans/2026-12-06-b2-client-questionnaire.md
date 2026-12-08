# B2 Client planning questionnaire Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The DJ sends the couple a private link to a questionnaire built from typed questions; the couple answers on a phone; the DJ reviews changes and applies them into the run of show, couple block and song lists.

**Architecture:**
- **Questions:** a zod discriminated union stored as jsonb on a one-per-event `questionnaires` row.
- **Couple access:** an unguessable token, stored only as a sha256 hash and checked by `security definer` functions (the 0048 pattern), with no service-role key.
- **Answers:** a single jsonb blob. "What changed" is a pure diff between `answers` and `applied_answers`.
- **Apply:** a DJ server-side write under normal RLS.

**Tech Stack:** Next 16 App Router, Supabase, zod 4, `@dnd-kit/sortable`, `node:crypto`, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-06-b2-client-questionnaire-design.md`. Requires the foundation and B1 plans.

## Global Constraints

- All of the foundation plan's Global Constraints apply.
- Tokens: 32 random bytes, base64url, in the URL `/plan/[token]`. Only `sha256(token)` (hex) is stored. The raw token never reaches the database or logs.
- Token functions: `security definer`, `set search_path = ''`, executable by `anon` and `authenticated`, revoked from `public`. An unknown or null hash does nothing and returns nothing.
- The answers payload is a JSON object no larger than 64 KB (`pg_column_size` or `octet_length(p_answers::text) <= 65536`).
- `/plan/*` is `noindex` and never returns event data beyond: event name, local date, DJ footer fields, title, intro, questions, answers, submitted/locked flags.
- The inactive-link copy is exactly "This link isn't active. Ask your DJ for a new one." The locked copy is exactly "Your DJ has finalized the plan."
- Apply never deletes `event_songs` rows with `source = 'dj'`.

## Review Focus

- **The DJ edits or deletes a question while the couple has the page open:** the couple's next save must not fail. Answers for unknown question ids are dropped on the next DJ-side parse, not rejected by the save function. Pinned in the `parseAnswers` tests.
- **The couple opens the link on two devices and edits both:** the last write wins, with no error. The page reloads answers on `visibilitychange`, so the second device catches up. Pinned in the e2e (two pages, same token).
- **A `moment_song` answer whose moment doesn't exist in the run of show:** review shows "Can't place: no First dance in the run of show", and applying skips it without marking it applied. Pinned in the `planApply` tests.
- **The DJ locks the questionnaire while the couple is typing:** the next save returns `locked`, and the page switches to read-only with the locked copy. Pinned in the e2e.
- **The DJ regenerates the link:** the old link shows the inactive copy immediately, including in an already-open tab on its next save. Pinned in the e2e.

---

### Task 1: Question and answer model

**Files:**
- Create: `lib/domain/questionnaire.ts`
- Test: `lib/domain/questionnaire.test.ts`

**Interfaces:**
- Consumes: `SongRef`, `parseSongRef`, `AnnouncedPerson`.
- Produces:
  - `type Question` (discriminated on `type`): every question has `{ id: string; label: string; help: string; required: boolean }`, plus one of:
    - `section`
    - `short_text` with `target: 'none' | 'couple_introduction'`
    - `long_text`
    - `single_choice` / `multi_choice` with `options: string[]; allowOther: boolean`
    - `song_list` with `target: 'must_play' | 'do_not_play' | 'none'; max: number | null`
    - `moment_song` with `momentKey: string; allowNote: boolean`
    - `people` with `target: { kind: 'couple' } | { kind: 'moment'; momentKey: string }; roleHint: string`
  - `parseQuestions(raw: unknown): Question[]`: skips and `console.error`s unknown or invalid entries, and drops duplicate ids after the first.
  - `type Answer`, per type:
    - text types: `string`
    - `single_choice`: `string`; `multi_choice`: `string[]`
    - `song_list`: `SongRef[]`
    - `moment_song`: `{ song: SongRef | null; note: string }`
    - `people`: `AnnouncedPerson[]`
  - `type Answers = Record<string, Answer>`
  - `parseAnswers(questions: Question[], raw: unknown): Answers`: keeps only ids that are present and valid for that question's type.
  - `missingRequired(questions: Question[], answers: Answers): string[]` (question ids)
  - `questionnaireTemplateBodySchema` (`{ title: string; intro: string; questions: unknown[] }`)

- [ ] **Step 1: Write failing tests.**
  - `parseQuestions` skips an entry with `type: 'date'` and keeps the rest.
  - It drops a duplicate id.
  - `parseAnswers` drops an answer for an unknown id, drops a `moment_song` answer with a string value, and keeps a valid `song_list`.
  - `missingRequired` flags an empty required `short_text` and ignores `section`.
- [ ] **Step 2:** `npx vitest run lib/domain/questionnaire.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement with `z.discriminatedUnion('type', …)`. Parse the list element by element so one bad entry doesn't fail the rest.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: questionnaire question model`.

### Task 2: Diff and apply plan

**Files:**
- Create: `lib/domain/questionnaireApply.ts`
- Test: `lib/domain/questionnaireApply.test.ts`

**Interfaces:**
- Consumes: `Question`, `Answers`, `sameSong`, `RunOfShowItem`, `EventSong`, `Planning`.
- Produces:
  - `type Change = { questionId: string; label: string; before: Answer | undefined; after: Answer | undefined }`
  - `diffAnswers(questions: Question[], applied: Answers, current: Answers): Change[]`, compared by JSON equality per question id
  - `type ApplyAction`, one of:
    - `{ kind: 'set_moment_song'; itemId: string; song: SongRef | null; note: string }`
    - `{ kind: 'set_moment_people'; itemId: string; people: AnnouncedPerson[] }`
    - `{ kind: 'set_couple_people'; people: { name: string; phonetic: string }[] }`
    - `{ kind: 'set_couple_introduction'; text: string }`
    - `{ kind: 'add_songs'; list: SongListKey; songs: SongRef[] }`
    - `{ kind: 'remove_client_songs'; list: SongListKey; songIds: string[] }`
    - `{ kind: 'mark_seen' }`
    - `{ kind: 'unplaceable'; reason: string }`
  - `planApply(change: Change, question: Question, ctx: { items: RunOfShowItem[]; songs: EventSong[] }): ApplyAction[]`
  - `describeAction(a: ApplyAction, ctx): string`, for example "Sets the song on First dance" or "Adds 3 songs to Do not play"

- [ ] **Step 1: Write failing tests.**
  - `diffAnswers` reports only the changed ids.
  - `moment_song` with `first_dance` present gives `set_moment_song` with that item's id; with it absent, `unplaceable`.
  - `people` with a couple target gives `set_couple_people` (only name and phonetic kept).
  - `short_text` with `couple_introduction` gives `set_couple_introduction`.
  - `song_list` to `do_not_play`: songs already on the list (by `sameSong`) are skipped. Songs removed from the answer map to `remove_client_songs` with only the ids of `source = 'client'` rows that `sameSong`-match; a matching `dj` row is never included.
  - Plain `long_text` gives `mark_seen`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: questionnaire diff and apply plan`.

### Task 3: Schema, token functions and token helpers

**Files:**
- Create: `supabase/migrations/0055_questionnaires.sql`
- Create: `lib/domain/planToken.ts`, `lib/domain/planToken.test.ts`
- Create: `lib/db/questionnaires.ts`

**Interfaces:**
- Produces (SQL):
  - `questionnaires(event_id uuid pk fk cascade, title text not null default 'Plan your music', intro text not null default '', questions jsonb not null default '[]', token_hash text unique, token_created_at timestamptz, answers jsonb not null default '{}', answers_updated_at timestamptz, submitted_at timestamptz, applied_answers jsonb not null default '{}', locked_at timestamptz, created_at, updated_at)`
  - Check constraints: `jsonb_typeof(answers) = 'object'`, `jsonb_typeof(questions) = 'array'`
  - Owner-only RLS
  - `questionnaire_for_token(p_hash text) returns jsonb`: the event name, `starts_at`, `timezone`, the DJ profile `business_name`, `logo_url`, `booking_url` and `instagram_handle` (when `events.branding->>'showDjFooter'` isn't `'false'`), plus `title`, `intro`, `questions`, `answers`, `submitted` and `locked`. `null` for an unknown hash.
  - `save_questionnaire_answers(p_hash text, p_answers jsonb) returns text`: `'ok' | 'locked' | 'inactive' | 'invalid'`
  - `submit_questionnaire(p_hash text) returns text`: same codes; `submitted_at = coalesce(submitted_at, now())`
- Produces (TS):
  - `generatePlanToken(): { token: string; hash: string }`
  - `hashPlanToken(token: string): string | null`: `null` unless the input is 43 base64url characters
  - `lib/db/questionnaires.ts`:
    - DJ side: `getQuestionnaire(eventId): Promise<QuestionnaireRow | null>`, `upsertQuestionnaire(eventId, patch: { title?; intro?; questions? })`, `setTokenHash(eventId, hash: string | null)`, `setLocked(eventId, locked: boolean)`, `markApplied(eventId, appliedAnswers: Answers)`
    - Couple side (anon client): `loadForToken(hash)`, `saveAnswers(hash, answers)`, `submit(hash)`

- [ ] **Step 1: Write failing tests:** a generated token is 43 characters and its hash is 64 hex characters, `hashPlanToken` of the token equals the generated hash, and it returns `null` for `"abc"` and for a 43-character string containing `"/"`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3: Implement** the migration and helpers. Then add a SQL smoke test in the migration review, run by `psql` against the local DB:
  - `save_questionnaire_answers` with an unknown hash returns `'inactive'`.
  - An array payload returns `'invalid'`.
  - A 70 KB payload returns `'invalid'`.
  - After `locked_at` is set, it returns `'locked'`.
- [ ] **Step 4:** `supabase db reset`, the Vitest run and the psql smoke test all pass.
- [ ] **Step 5:** Commit `feat: questionnaire schema and token functions`.

### Task 4: DJ questionnaire editor and link controls

**Files:**
- Create in `app/dj/[eventId]/(tabs)/planning/`:
  - `QuestionnaireSection.tsx`
  - `QuestionList.tsx`
  - `QuestionEditor.tsx` (a small form for each type)
  - `PlanLinkControls.tsx`
- Create: `lib/domain/questionnaireTemplates.ts` (`STANDARD_WEDDING_QUESTIONNAIRE`), with a test
- Create: `app/api/dj/[eventId]/questionnaire/route.ts` (PATCH title, intro and questions; PUT apply template), `app/api/dj/[eventId]/questionnaire/template/route.ts` (POST save as template)
- Modify: `app/dj/[eventId]/(tabs)/planning/page.tsx`
- Test: `e2e/questionnaire.spec.ts` (DJ part)

**Interfaces:**
- Consumes: Task 3 db functions, `generatePlanToken`, `templatesFor`, `listRunOfShow`.
- Produces: server actions in `PlanLinkControls`:
  - `createLink(eventId): Promise<{ url: string }>`: generates the token, stores the hash, and returns `${siteOrigin}/plan/${token}` once
  - `turnOffLink(eventId)`
  - `setLock(eventId, locked)`

- [ ] **Step 1: Write failing tests.**
  - Vitest: `STANDARD_WEDDING_QUESTIONNAIRE` parses with `parseQuestions` without dropping anything. Its sections are About you, Grand entrance, Key moments and Music. The `moment_song` keys are `grand_entrance`, `first_dance`, `parent_dance_1`, `parent_dance_2`, `cake_cutting` and `last_dance`. It has a `people` question on `grand_entrance`, one on `toasts`, and one targeting the couple.
  - Playwright:
    1. Apply the standard questionnaire.
    2. Delete the last-dance question.
    3. Add a `single_choice` question with two options, then reorder it.
    4. Create the link: the full URL is visible with a "Copy link" button.
    5. After a reload, only "Link created …", "Regenerate link" and "Turn off link" show.
    6. With no run of show, `moment_song` questions show "No matching moment in the run of show."
- [ ] **Step 2:** Run both. Expected: FAIL.
- [ ] **Step 3:** Implement. Question ids come from `crypto.randomUUID()` when a question is added. The PATCH body is validated with `parseQuestions`, and the request fails with 400 if any entry was dropped.
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5:** Commit `feat: DJ questionnaire editor and plan link`.

### Task 5: Couple page `/plan/[token]`

**Files:**
- Create: `app/plan/[token]/page.tsx`, `app/plan/[token]/PlanForm.tsx` (client)
- Create: `app/api/plan/[token]/route.ts` (GET load, PUT save), `app/api/plan/[token]/submit/route.ts` (POST)
- Create in `app/plan/[token]/inputs/`: `TextInput.tsx`, `ChoiceInput.tsx`, `SongListInput.tsx`, `MomentSongInput.tsx`, `PeopleInput.tsx`
- Modify: `middleware.ts` only if `/plan` needs excluding from DJ auth (check its matcher)
- Test: `e2e/questionnaire.spec.ts` (couple part, mobile viewport)

**Interfaces:**
- Consumes: `hashPlanToken`, `loadForToken`, `saveAnswers`, `submit`, `parseQuestions`, `parseAnswers`, `missingRequired`, `SongPicker`, `PeopleEditor` (B1), the DJ footer component (A2).
- Produces: the routes return `{ status: 'ok' | 'locked' | 'inactive' | 'invalid' }`. An invalid token shape is treated as `inactive` without any database call.

- [ ] **Step 1: Write failing Playwright tests** (viewport 390×844).
  1. The couple sees the event name and DJ footer, fills the couple names, picks a first-dance song (search) and adds "Shout" to do-not-play.
  2. After a reload the answers persist ("Saved" shows after the debounce).
  3. Submitting with a required field empty shows which one; filling it and submitting shows "Sent to your DJ".
  4. Second page, same token: after editing on page A, page B shows the edit once its tab becomes visible.
  5. The DJ locks it, and the couple's next edit shows "Your DJ has finalized the plan." read-only.
  6. The DJ regenerates the link, and the old URL shows "This link isn't active. Ask your DJ for a new one."
  7. The `/plan` response HTML has `noindex`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Saves are debounced (about 800 ms) and send the whole `answers`.
  - On `visibilitychange` to visible, reload.
  - The page sets `metadata.robots` to noindex and uses no guest identity or localStorage.
  - The routes never log the token.
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5:** Commit `feat: couple planning page`.

### Task 6: Review and apply

**Files:**
- Create: `app/dj/[eventId]/(tabs)/planning/ChangesPanel.tsx`
- Create: `app/api/dj/[eventId]/questionnaire/apply/route.ts` (POST `{ questionIds: string[] | 'all' }`)
- Create: `lib/db/questionnaireApply.ts`
- Modify: `app/dj/[eventId]/(tabs)/layout.tsx` (a dot on the Planning tab when the diff isn't empty)
- Test: `e2e/questionnaire.spec.ts` (apply part)

**Interfaces:**
- Consumes: `diffAnswers`, `planApply`, `describeAction`, `updateItem`, `updatePlanning`, `addEventSong`, `removeEventSong`, `markApplied`.
- Produces: `executeApply(eventId, actions: ApplyAction[]): Promise<void>`. It runs the actions in order. `unplaceable` is a no-op, and its question id is excluded from `markApplied`. `applied_answers` for the applied ids is set to their current answers.

- [ ] **Step 1: Write a failing Playwright test.**
  1. Starting from the couple part's state, the DJ sees "Changes from the couple", including "Sets the song on First dance" and "Adds 1 song to Do not play".
  2. Apply all. The run-of-show First dance shows the song, the Songs section shows "Shout" (client), and the DJ print header shows the couple names.
  3. The panel is empty and the tab dot is gone.
  4. The couple removes "Shout". The DJ sees the removal and applies it: "Shout" is gone. A DJ-added "Shout" (added before the couple's) would remain; seed this case too.
  5. Delete the run-of-show First dance, and the couple changes the first-dance song. Review shows it as can't-place, and applying leaves it pending.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement. The panel's "Apply" sends a single question id and "Apply all" sends `'all'`. The route loads fresh state, re-plans on the server and never trusts client-sent actions.
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5:** Commit `feat: review and apply questionnaire changes`.

### Task 7: Verify and security review

- [ ] `npm run test`, `npm run lint`, `npm run build` and `npm run test:e2e` all pass.
- [ ] Run `/security-review` on the branch, focused on the token functions, `/api/plan/*` and `/plan` output. Record the outcome in the PR, including the rate-limiting decision.
- [ ] Deploy note: apply `0055` before deploying the code.
