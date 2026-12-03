# Trivia Question Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the trivia tab's create-only question list with a two-pane editor (question list left, edit/create form right) supporting edit, delete, question-level drag reorder, choice-level drag reorder, and a global autosave toggle with a "last saved" indicator.

**Architecture:** `trivia/page.tsx` stays a thin server component (auth + enabled-apps check + initial fetch) rendering a new client-component tree (`TriviaQuestionEditor` → `QuestionList` + `QuestionForm`) that talks to four new API routes backed by four new `lib/db/questions.ts` functions. Drag reorder uses dnd-kit for both panes. Pure business logic (autosave status text, draft validation) lives in `lib/domain/` and is vitest-unit-tested; the API/DB/UI integration is proven by one new Playwright e2e spec, matching this repo's existing test boundary (no DB mocking, no React component-test harness installed).

**Tech Stack:** Next.js (App Router) client component + Route Handlers, Supabase (Postgres + RLS), `@dnd-kit/core` + `@dnd-kit/sortable` (new dependency), `@base-ui/react/alert-dialog` (already a dependency, unused so far), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-02-trivia-question-editor-design.md`

## Global Constraints

- `correct_choice_index` must never be exposed through any guest-facing path — all new code here reads/writes the base `questions` table only, never `questions_public`.
- Every mutation is scoped to the event's owning DJ: API routes check `supabase.auth.getUser()` (401 if absent) then explicit ownership (404 if the event/question isn't theirs), same shape as `app/api/requests/[requestId]/accept/route.ts` / `requestBelongsToDj`. The `questions` RLS policy ("dj manages own questions") is defense in depth underneath this, not a substitute for it.
- No modal/dialog component exists yet except the one this plan adds for delete-confirm — don't generalize it into a dialog system.
- This repo's test boundary: pure functions in `lib/domain/` get Vitest unit tests; Supabase-backed `lib/db/*` functions and API routes have no unit-test harness today and are proven via Playwright e2e instead. Follow that boundary — don't add component-test or DB-mocking infrastructure.
- Reordering (`questions.order`) requires the `unique(event_id, "order")` constraint to be deferrable, or a multi-row reorder write will hit a unique violation mid-transaction.

## Review Focus

- Deleting the choice currently marked correct, or shrinking below 2 choices, must be rejected with a clear error, not silently saved with a dangling/invalid `correctChoiceIndex`.
- Saving a question with empty text or with no choice marked correct must be rejected client-side before any network call.
- Switching the selected question while a debounced autosave for the previously-selected question is still pending must not let that pending write land against the newly-selected question.
- Deleting the question currently open in the right-hand form must clear/reset that form rather than continuing to show a form bound to a now-deleted id.
- A failed autosave or reorder request (network/server error) must roll back the optimistic UI change and surface an error, not silently claim "saved" / leave the list in the post-drop order.

---

### Task 1: Migration — make question order reorderable

**Files:**
- Create: `supabase/migrations/0009_questions_order_deferrable.sql`

**Interfaces:**
- Produces: the `questions_event_id_order_key` unique constraint becomes `DEFERRABLE INITIALLY DEFERRED`, so later tasks can write a whole new `order` permutation inside one transaction without an intermediate collision.

- [ ] **Step 1: Write the migration**

```sql
-- supabase/migrations/0009_questions_order_deferrable.sql
alter table questions
  alter constraint questions_event_id_order_key deferrable initially deferred;
```

- [ ] **Step 2: Apply it locally and verify**

Run: `supabase db reset` (or the project's equivalent local-migration-apply command)
Expected: migration applies with no error; `\d questions` in `psql` shows the constraint as `DEFERRABLE INITIALLY DEFERRED`.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/0009_questions_order_deferrable.sql
git commit -m "fix: make questions order constraint deferrable for bulk reorder"
```

---

### Task 2: Data layer — update/delete/reorder/ownership for questions

**Files:**
- Modify: `lib/db/questions.ts`

**Interfaces:**
- Consumes: existing `createClient` from `@/lib/supabase/serverClient` (already imported in this file).
- Produces (used by Task 3's API routes):
  - `updateQuestion(questionId: string, patch: { text: string; choices: string[]; correctChoiceIndex: number }): Promise<void>`
  - `deleteQuestion(questionId: string): Promise<void>` — deletes the row only; does not compact order (caller's job, see Task 3).
  - `reorderQuestions(eventId: string, orderedQuestionIds: string[]): Promise<void>` — writes `order` = array index of each id, `.eq('event_id', eventId)` scoped, in one transaction (relies on Task 1's deferrable constraint).
  - `questionBelongsToDj(questionId: string, djUserId: string): Promise<boolean>` — same shape as `requestBelongsToDj` in `lib/db/songRequests.ts:80-90`.

- [ ] **Step 1: Implement `questionBelongsToDj`**

Mirror `requestBelongsToDj` (`lib/db/songRequests.ts:80-90`): select `id, events!inner(dj_user_id)` from `questions` filtered by `id` and `events.dj_user_id`, return `data !== null`.

- [ ] **Step 2: Implement `updateQuestion`**

`supabase.from('questions').update({ text, choices, correct_choice_index }).eq('id', questionId)`; `if (error) throw error`.

- [ ] **Step 3: Implement `deleteQuestion`**

`supabase.from('questions').delete().eq('id', questionId)`; `if (error) throw error`.

- [ ] **Step 4: Implement `reorderQuestions`**

Supabase-js has no multi-row "update different values per row" helper, so issue one `update().eq('id', id).eq('event_id', eventId)` call per entry in `orderedQuestionIds` (index = new order), awaiting all with `Promise.all`. The deferred constraint (Task 1) means these can land in any order within the request without a transient collision. Throw if any call errors.

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors in `lib/db/questions.ts`.

- [ ] **Step 6: Commit**

```bash
git add lib/db/questions.ts
git commit -m "feat: add update/delete/reorder/ownership functions for trivia questions"
```

---

### Task 3: API routes — question CRUD + reorder

**Files:**
- Create: `app/api/dj/[eventId]/trivia/questions/route.ts` (POST)
- Create: `app/api/dj/[eventId]/trivia/questions/[questionId]/route.ts` (PATCH, DELETE)
- Create: `app/api/dj/[eventId]/trivia/questions/reorder/route.ts` (PATCH)

**Interfaces:**
- Consumes: `createClient` (`@/lib/supabase/serverClient`), `getEventById` (`@/lib/db/events`), and from Task 2: `createQuestion`, `listQuestionsForEvent` (existing), `updateQuestion`, `deleteQuestion`, `reorderQuestions`, `questionBelongsToDj`.
- Produces (used by Task 10's `TriviaQuestionEditor`):
  - `POST /api/dj/[eventId]/trivia/questions` — body `{ text: string; choices: string[]; correctChoiceIndex: number }` → `201 { id: string }`, or `401`/`404`.
  - `PATCH /api/dj/[eventId]/trivia/questions/[questionId]` — body `{ text; choices; correctChoiceIndex }` → `200 { ok: true }`, or `401`/`404`.
  - `DELETE /api/dj/[eventId]/trivia/questions/[questionId]` → `200 { ok: true }` (deletes, then compacts remaining order), or `401`/`404`.
  - `PATCH /api/dj/[eventId]/trivia/questions/reorder` — body `{ orderedQuestionIds: string[] }` → `200 { ok: true }`, or `401`/`404`.

- [ ] **Step 1: Implement the create route**

In `route.ts`: get the user (401 if none), load the event via `getEventById(eventId)` and compare `event.djUserId` to the user id (404 if mismatch/missing — mirror `requireDjOwnedEvent`'s check but return a `Response.json` instead of redirecting), compute the next `order` as `(await listQuestionsForEvent(eventId)).length`, call `createQuestion`, return `Response.json({ id }, { status: 201 })`.

- [ ] **Step 2: Implement the update + delete routes**

In the `[questionId]/route.ts`: for both `PATCH` and `DELETE`, get the user (401 if none), check `questionBelongsToDj(questionId, user.id)` (404 if false). `PATCH` calls `updateQuestion` with the body and returns `{ ok: true }`. `DELETE` calls `deleteQuestion`, then calls `reorderQuestions(eventId, remainingIdsInOrder)` — `eventId` is already the route's own path param (no extra lookup needed), `remainingIdsInOrder` comes from `listQuestionsForEvent(eventId)` re-fetched after the delete — returns `{ ok: true }`.

- [ ] **Step 3: Implement the reorder route**

In `reorder/route.ts`: get the user (401 if none), load the event via `getEventById(eventId)` and compare `djUserId` (404 if mismatch), call `reorderQuestions(eventId, orderedQuestionIds)`, return `{ ok: true }`.

- [ ] **Step 4: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors in the three new route files.

- [ ] **Step 5: Commit**

```bash
git add app/api/dj/[eventId]/trivia/questions
git commit -m "feat: add CRUD and reorder API routes for trivia questions"
```

---

### Task 4: `AlertDialog` UI primitive

**Files:**
- Create: `components/ui/alert-dialog.tsx`

**Interfaces:**
- Consumes: `AlertDialog` primitive from `@base-ui/react/alert-dialog` (already an installed dependency, per `package.json`; unused elsewhere in the repo so far).
- Produces (used by Task 9's `QuestionList`): `AlertDialog`, `AlertDialogTrigger`, `AlertDialogPortal`, `AlertDialogBackdrop`, `AlertDialogPopup`, `AlertDialogTitle`, `AlertDialogDescription`, `AlertDialogClose` — name these to match whatever sub-components `@base-ui/react/alert-dialog` actually exports (check its shipped types under `node_modules/@base-ui/react` — follow the exact wrapping pattern already used in `components/ui/tabs.tsx:1-20` and `components/ui/button.tsx` for how a base-ui primitive is re-exported with `cn`/`cva` styling applied).

- [ ] **Step 1: Write the wrapper component**

Follow `components/ui/tabs.tsx`'s structure: import each base-ui `AlertDialog.*` sub-part, re-export a same-named wrapper applying `data-slot` + `cn(...)` Tailwind classes (small centered popup panel, backdrop overlay, title/description text styles, no animation library — matches the design doc's "keep it minimal" call).

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors in `components/ui/alert-dialog.tsx`.

- [ ] **Step 3: Commit**

```bash
git add components/ui/alert-dialog.tsx
git commit -m "feat: add AlertDialog UI primitive"
```

---

### Task 5: `autosaveStatus` pure domain function

**Files:**
- Create: `lib/domain/autosaveStatus.ts`
- Test: `lib/domain/autosaveStatus.test.ts`

**Interfaces:**
- Produces (used by Task 10's `TriviaQuestionEditor`): `formatAutosaveStatus(input: { isSaving: boolean; isDirty: boolean; lastSavedAt: Date | null; now: Date }): string`

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, it, expect } from 'vitest'
import { formatAutosaveStatus } from './autosaveStatus'

describe('formatAutosaveStatus', () => {
  it('shows Saving… while a save is in flight, regardless of dirty state', () => {
    expect(formatAutosaveStatus({ isSaving: true, isDirty: true, lastSavedAt: null, now: new Date() })).toBe('Saving…')
  })

  it('shows Unsaved changes when dirty and not saving', () => {
    expect(formatAutosaveStatus({ isSaving: false, isDirty: true, lastSavedAt: null, now: new Date() })).toBe('Unsaved changes')
  })

  it('shows nothing when clean and never saved', () => {
    expect(formatAutosaveStatus({ isSaving: false, isDirty: false, lastSavedAt: null, now: new Date() })).toBe('')
  })

  it('shows "Last saved just now" under 5 seconds', () => {
    const now = new Date('2026-01-01T00:00:04Z')
    const lastSavedAt = new Date('2026-01-01T00:00:00Z')
    expect(formatAutosaveStatus({ isSaving: false, isDirty: false, lastSavedAt, now })).toBe('Last saved just now')
  })

  it('shows seconds-ago between 5 and 59 seconds', () => {
    const now = new Date('2026-01-01T00:00:30Z')
    const lastSavedAt = new Date('2026-01-01T00:00:00Z')
    expect(formatAutosaveStatus({ isSaving: false, isDirty: false, lastSavedAt, now })).toBe('Last saved 30s ago')
  })

  it('shows minutes-ago at 60 seconds and above', () => {
    const now = new Date('2026-01-01T00:02:00Z')
    const lastSavedAt = new Date('2026-01-01T00:00:00Z')
    expect(formatAutosaveStatus({ isSaving: false, isDirty: false, lastSavedAt, now })).toBe('Last saved 2m ago')
  })

  it('shows hours-ago at 60 minutes and above', () => {
    const now = new Date('2026-01-01T02:00:00Z')
    const lastSavedAt = new Date('2026-01-01T00:00:00Z')
    expect(formatAutosaveStatus({ isSaving: false, isDirty: false, lastSavedAt, now })).toBe('Last saved 2h ago')
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run lib/domain/autosaveStatus.test.ts`
Expected: FAIL with "Cannot find module './autosaveStatus'" (or similar).

- [ ] **Step 3: Implement `formatAutosaveStatus`**

Priority order: `isSaving` → `'Saving…'`; else `isDirty` → `'Unsaved changes'`; else `lastSavedAt === null` → `''`; else compute `elapsedSeconds = Math.floor((now.getTime() - lastSavedAt.getTime()) / 1000)` and format per the test table above (`< 5s` → `'Last saved just now'`, `< 60s` → `` `Last saved ${elapsedSeconds}s ago` ``, `< 3600s` → `` `Last saved ${Math.floor(elapsedSeconds / 60)}m ago` ``, else `` `Last saved ${Math.floor(elapsedSeconds / 3600)}h ago` ``).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run lib/domain/autosaveStatus.test.ts`
Expected: PASS, all 7 tests.

- [ ] **Step 5: Commit**

```bash
git add lib/domain/autosaveStatus.ts lib/domain/autosaveStatus.test.ts
git commit -m "feat: add formatAutosaveStatus domain helper"
```

---

### Task 6: `validateQuestionDraft` pure domain function

**Files:**
- Create: `lib/domain/questionValidation.ts`
- Test: `lib/domain/questionValidation.test.ts`

**Interfaces:**
- Produces (used by Task 8's `QuestionForm`): `validateQuestionDraft(draft: { text: string; choices: string[]; correctChoiceIndex: number | null }): string | null` — returns an error message, or `null` if the draft is valid.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, it, expect } from 'vitest'
import { validateQuestionDraft } from './questionValidation'

describe('validateQuestionDraft', () => {
  it('rejects empty text', () => {
    expect(validateQuestionDraft({ text: '', choices: ['A', 'B'], correctChoiceIndex: 0 })).toBe('Question text is required.')
  })

  it('rejects whitespace-only text', () => {
    expect(validateQuestionDraft({ text: '   ', choices: ['A', 'B'], correctChoiceIndex: 0 })).toBe('Question text is required.')
  })

  it('rejects fewer than 2 choices', () => {
    expect(validateQuestionDraft({ text: 'Q', choices: ['A'], correctChoiceIndex: 0 })).toBe('At least 2 choices are required.')
  })

  it('rejects an empty choice', () => {
    expect(validateQuestionDraft({ text: 'Q', choices: ['A', ''], correctChoiceIndex: 0 })).toBe('Choices cannot be empty.')
  })

  it('rejects no correct choice selected', () => {
    expect(validateQuestionDraft({ text: 'Q', choices: ['A', 'B'], correctChoiceIndex: null })).toBe('Select which choice is correct.')
  })

  it('rejects a correct choice index that is out of range (e.g. after deleting that choice)', () => {
    expect(validateQuestionDraft({ text: 'Q', choices: ['A', 'B'], correctChoiceIndex: 5 })).toBe('Select which choice is correct.')
  })

  it('accepts a valid draft', () => {
    expect(validateQuestionDraft({ text: 'Q', choices: ['A', 'B'], correctChoiceIndex: 1 })).toBeNull()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run lib/domain/questionValidation.test.ts`
Expected: FAIL with "Cannot find module './questionValidation'".

- [ ] **Step 3: Implement `validateQuestionDraft`**

Check in order: `text.trim() === ''` → `'Question text is required.'`; `choices.length < 2` → `'At least 2 choices are required.'`; any `choices[i].trim() === ''` → `'Choices cannot be empty.'`; `correctChoiceIndex === null || correctChoiceIndex < 0 || correctChoiceIndex >= choices.length` → `'Select which choice is correct.'`; else `null`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run lib/domain/questionValidation.test.ts`
Expected: PASS, all 7 tests.

- [ ] **Step 5: Commit**

```bash
git add lib/domain/questionValidation.ts lib/domain/questionValidation.test.ts
git commit -m "feat: add validateQuestionDraft domain helper"
```

---

### Task 7: Install dnd-kit

**Files:**
- Modify: `package.json`, `package-lock.json` (or the repo's lockfile)

**Interfaces:**
- Produces: `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` available to Tasks 8 and 9.

- [ ] **Step 1: Install**

Run: `npm install @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities`
Expected: packages added to `package.json` dependencies, lockfile updated, no install errors.

- [ ] **Step 2: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: add dnd-kit for drag-to-reorder"
```

---

### Task 8: `QuestionForm` — right pane

**Files:**
- Create: `app/dj/[eventId]/(tabs)/trivia/QuestionForm.tsx`

**Interfaces:**
- Consumes: `validateQuestionDraft` (Task 6), `Input`/`Button`/`Label` (`@/components/ui/*`), `arrayMove` from `@dnd-kit/sortable`, `DndContext`/`SortableContext` from `@dnd-kit/core`/`@dnd-kit/sortable`.
- Produces (used by Task 10's `TriviaQuestionEditor`):
  ```ts
  type QuestionDraft = { text: string; choices: string[]; correctChoiceIndex: number | null }
  function QuestionForm(props: {
    draft: QuestionDraft
    onChange: (draft: QuestionDraft) => void
    onSave: () => void
    onDelete?: () => void // present only when editing an existing question
    saveDisabled: boolean // true when autosave is on, or when the draft is clean/invalid
    saveLabel: string // "Save" or "Add question"
  }): JSX.Element
  ```

- [ ] **Step 1: Implement the form shell**

Text `Input` bound to `draft.text`, each `onChange` calls `props.onChange({ ...draft, text: value })` (and likewise for every other field below) — this component is fully controlled, it owns no save/validation-call state itself beyond local uncommitted keystrokes.

- [ ] **Step 2: Implement the sortable choices list**

Wrap the choice `Input`s in a dnd-kit `DndContext`/`SortableContext` (vertical list strategy); each row has a drag handle, its `Input`, a radio/selector bound to `draft.correctChoiceIndex === index` (selecting it calls `onChange({ ...draft, correctChoiceIndex: index })`), and a remove button. On drag end, call `onChange({ ...draft, choices: arrayMove(draft.choices, oldIndex, newIndex), correctChoiceIndex: <the correct choice's new index after the move> })` — recompute `correctChoiceIndex` by tracking which choice (not which position) was correct before the move, so marking survives reordering. Add a "+ choice" button appending `''` to `draft.choices`.

- [ ] **Step 3: Wire validation and Save/Delete**

Compute `const error = validateQuestionDraft(draft)` on every render; show it via `Alert` when non-null; the Save `Button` is disabled when `saveDisabled || error !== null`, calling `props.onSave()` on click. Render a destructive `Button` calling `props.onDelete?.()` only when `props.onDelete` is provided.

- [ ] **Step 4: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors in `QuestionForm.tsx`.

- [ ] **Step 5: Commit**

```bash
git add app/dj/[eventId]/(tabs)/trivia/QuestionForm.tsx
git commit -m "feat: add QuestionForm right pane"
```

---

### Task 9: `QuestionList` — left pane

**Files:**
- Create: `app/dj/[eventId]/(tabs)/trivia/QuestionList.tsx`

**Interfaces:**
- Consumes: `AlertDialog*` (Task 4), `Button` (`@/components/ui/button`), `DndContext`/`SortableContext`/`arrayMove` (`@dnd-kit/core`, `@dnd-kit/sortable`).
- Produces (used by Task 10's `TriviaQuestionEditor`):
  ```ts
  type QuestionSummary = { id: string; text: string }
  function QuestionList(props: {
    questions: QuestionSummary[]
    selectedId: string | null
    onSelect: (id: string) => void
    onReorder: (orderedIds: string[]) => void
    onDelete: (id: string) => void
    onNew: () => void
  }): JSX.Element
  ```

- [ ] **Step 1: Implement the sortable list**

`DndContext`/`SortableContext` (vertical list strategy) over `props.questions`; each row is a button showing truncated `text`, selected (via `aria-pressed`/active styling) when `id === props.selectedId`, calling `props.onSelect(id)` on click. On drag end, call `props.onReorder(arrayMove(props.questions, oldIndex, newIndex).map((q) => q.id))`.

- [ ] **Step 2: Implement delete-with-confirm**

Each row gets a destructive `Button` that opens an `AlertDialog` (Task 4) showing the question's text and Cancel/Delete actions; Delete calls `props.onDelete(id)` and closes the dialog.

- [ ] **Step 3: Implement the "+ New question" row**

A `Button` at the bottom of the list calling `props.onNew()`.

- [ ] **Step 4: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors in `QuestionList.tsx`.

- [ ] **Step 5: Commit**

```bash
git add app/dj/[eventId]/(tabs)/trivia/QuestionList.tsx
git commit -m "feat: add QuestionList left pane"
```

---

### Task 10: `TriviaQuestionEditor` — orchestrator

**Files:**
- Create: `app/dj/[eventId]/(tabs)/trivia/TriviaQuestionEditor.tsx`

**Interfaces:**
- Consumes: `QuestionForm` (Task 8), `QuestionList` (Task 9), `formatAutosaveStatus` (Task 5), `validateQuestionDraft` (Task 6), the four API routes (Task 3).
- Produces (used by Task 11's `page.tsx`):
  ```ts
  type InitialQuestion = { id: string; order: number; text: string; choices: string[]; correctChoiceIndex: number }
  function TriviaQuestionEditor(props: { eventId: string; initialQuestions: InitialQuestion[] }): JSX.Element
  ```

- [ ] **Step 1: Implement state shape**

`questions: InitialQuestion[]` (seeded from `props.initialQuestions`), `selectedId: string | null` (default: first question's id, or `null` if none), `draft: QuestionDraft | null` (derived from the selected question, or a blank draft when "New question" was clicked), `autosaveOn: boolean` (default `true`), `isSaving`, `isDirty`, `lastSavedAt: Date | null`.

- [ ] **Step 2: Implement selection + the pending-write cancellation guard**

On `QuestionList`'s `onSelect`/`onNew`, before switching `selectedId`/`draft`: if a debounce timer from Step 3 is pending for the *previous* selection, clear it (do not let it fire against the new selection) — this is the fix for the Review Focus item on stale autosave writes. Track the debounce timer id in a ref so it survives re-renders and is clearable on unmount/selection-change.

- [ ] **Step 3: Implement autosave debounce + manual save**

On every `draft` change: if `autosaveOn` and `validateQuestionDraft(draft) === null`, (re)start a ~1s debounce timer that calls the save routine (Step 4); if autosave is off, just mark `isDirty = true` and let the `QuestionForm`'s Save button (wired to the same save routine) do the write.

- [ ] **Step 4: Implement the save routine**

`async function save()`: set `isSaving = true`; `PATCH` `/api/dj/${eventId}/trivia/questions/${selectedId}` (or `POST .../questions` if `selectedId === null`, then set the returned id as the new `selectedId`) with the draft; on success, update local `questions` state, set `isSaving = false`, `isDirty = false`, `lastSavedAt = new Date()`; on failure, set `isSaving = false`, keep `isDirty = true`, and surface an `Alert` error (do not clear the user's edits).

- [ ] **Step 5: Implement delete, with the open-form-reset guard**

On `QuestionList`'s `onDelete(id)`: optimistically remove it from `questions`; `DELETE` the API route; on success, if `id === selectedId`, reset `selectedId`/`draft` to the next remaining question (or `null`/blank if none) — this is the fix for the Review Focus item on deleting the open question. On failure, restore the removed question in `questions` and surface an error.

- [ ] **Step 6: Implement reorder, with rollback on failure**

On `QuestionList`'s `onReorder(orderedIds)`: optimistically reorder local `questions` to match; `PATCH` the reorder route with `{ orderedQuestionIds: orderedIds }`; on failure, restore the previous `questions` order and surface an error.

- [ ] **Step 7: Implement the top bar**

Autosave toggle bound to `autosaveOn` (a plain checkbox/switch using existing UI primitives — no new component needed); status text from `formatAutosaveStatus({ isSaving, isDirty, lastSavedAt, now: new Date() })`, re-rendered on an interval (e.g. every 5s via `useEffect`/`setInterval`) so "Xs ago" keeps advancing; a Save `Button` shown only when `!autosaveOn`, disabled when `!isDirty`.

- [ ] **Step 8: Compose the layout**

Render the top bar (Step 7) above a two-column layout: `<QuestionList questions={questions.map(q => ({id: q.id, text: q.text}))} selectedId={selectedId} onSelect={...} onReorder={...} onDelete={...} onNew={...} />` on the left, `<QuestionForm draft={draft} onChange={setDraft} onSave={save} onDelete={selectedId ? () => onDeleteQuestion(selectedId) : undefined} saveDisabled={autosaveOn || isSaving || validateQuestionDraft(draft) !== null || !isDirty} saveLabel={selectedId ? 'Save' : 'Add question'} />` on the right. Render nothing in the right pane (or a blank/disabled state) when `draft === null`.

- [ ] **Step 9: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors in `TriviaQuestionEditor.tsx`.

- [ ] **Step 10: Commit**

```bash
git add app/dj/[eventId]/(tabs)/trivia/TriviaQuestionEditor.tsx
git commit -m "feat: add TriviaQuestionEditor orchestrator"
```

---

### Task 11: Wire the editor into the trivia page

**Files:**
- Modify: `app/dj/[eventId]/(tabs)/trivia/page.tsx`

**Interfaces:**
- Consumes: `TriviaQuestionEditor` (Task 10), existing `requireDjOwnedEvent`, `getEnabledApps`, `listQuestionsForEvent`.

- [ ] **Step 1: Replace the inline list/form with the new component**

Keep the existing auth/`enabledApps` checks (`page.tsx:20-26`) and the `listQuestionsForEvent(eventId)` fetch; remove `addQuestionAction` and the `<ol>`/inline `<form>` (`page.tsx:30-62`); render `<TriviaQuestionEditor eventId={eventId} initialQuestions={questions} />` inside the existing `Card`. Drop the `saved` search-param handling (no longer meaningful — the new UI gives its own save feedback via the top bar).

- [ ] **Step 2: Build check**

Run: `npm run build`
Expected: builds with no type or lint errors.

- [ ] **Step 3: Commit**

```bash
git add app/dj/[eventId]/(tabs)/trivia/page.tsx
git commit -m "feat: wire TriviaQuestionEditor into the trivia tab"
```

---

### Task 12: E2E coverage

**Files:**
- Create: `e2e/trivia-editor.spec.ts`

**Interfaces:**
- Consumes: `seedEvent`, `teardownEvent`, `seedQuestion` (`e2e/helpers/seed.ts`), `waitForMagicLink` (`e2e/helpers/mailpit.ts`), the `loginAsDj` pattern from `e2e/trivia.spec.ts:8-19` (duplicate it locally, matching that file's existing convention of not sharing it via a helper).

- [ ] **Step 1: Write the create/edit/delete/reorder happy-path test**

```ts
test('DJ can create, edit, reorder, and delete trivia questions', async ({ page, seededEvent }) => {
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${seededEvent.eventId}/trivia`)

  // Create
  await page.getByRole('button', { name: '+ New question' }).click()
  await page.getByPlaceholder('Question text').fill('2+2?')
  await page.getByPlaceholder('Choice').first().fill('3')
  await page.getByPlaceholder('Choice').nth(1).fill('4')
  await page.getByRole('radio').nth(1).check()
  await page.getByRole('button', { name: /^(Save|Add question)$/ }).click()
  await expect(page.getByText('2+2?')).toBeVisible()

  // Edit
  await page.getByText('2+2?').click()
  await page.getByPlaceholder('Question text').fill('2+2=?')
  await expect(page.getByText(/Last saved/)).toBeVisible({ timeout: 5000 })

  // Delete, with confirm dialog
  await page.getByRole('button', { name: 'Delete' }).first().click()
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await page.getByRole('button', { name: 'Delete' }).last().click()
  await expect(page.getByText('2+2=?')).toHaveCount(0)
})
```

Adapt selectors to whatever exact copy/placeholders Tasks 8-9 actually implement — the plan fixes behavior, not final pixel-level copy (per the design doc's "left to the builder" section).

- [ ] **Step 2: Write the Review Focus regression tests**

Using `seedQuestion` to pre-seed two questions, cover:
- Selecting question A, typing an edit, immediately selecting question B before the autosave debounce fires, then reloading the page — question A's edit must NOT have been lost mid-flight onto question B, and B's text must be unchanged. (Guards the stale-autosave-write Review Focus item.)
- Opening a question for edit, then deleting it from the list — the right pane must reset (e.g. show the blank "New question" state or auto-select another question), not keep displaying the deleted question's now-stale form.
- Intercepting the reorder PATCH to force a `500` (`page.route(...)`), dragging a question, and asserting the list visually snaps back to its pre-drag order with an error shown.

- [ ] **Step 3: Run the e2e suite**

Run: `npm run test:e2e -- e2e/trivia-editor.spec.ts`
Expected: all tests PASS.

- [ ] **Step 4: Commit**

```bash
git add e2e/trivia-editor.spec.ts
git commit -m "test: add e2e coverage for trivia question editor"
```
