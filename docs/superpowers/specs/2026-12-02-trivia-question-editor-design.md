# Trivia question editor: design

## Intent / why

Trivia question management today is create-only (`app/dj/[eventId]/(tabs)/trivia/page.tsx`): a DJ can add a question but can't fix a typo, change choices, remove a bad question, or reorder the set without re-entering everything. This adds edit, delete, and drag-to-reorder for trivia questions, with dragging feeling natural.

## Goals

- DJ can edit a question's text, choices, and correct-choice marker after creation.
- DJ can reorder choices *within* a question by dragging, not just reorder questions.
- DJ can delete a question, behind a confirm dialog.
- DJ can reorder questions by dragging, and the new order persists (`questions.order`).
- Create, edit, and reorder live on one persistent two-pane surface: question list on the left, the selected question's (or a blank new question's) form on the right.
- An autosave toggle, global (all questions, not per-question): on means edits save automatically (debounced) with a live "last saved Xs ago" indicator; off means a Save button appears, enabled only while there are unsaved changes. Both the toggle and the saved-state indicator live at the top of the editor.

## Non-goals

- Bulk import/export of questions.
- Concurrent-edit conflict resolution (two DJs/tabs editing the same event simultaneously) — out of scope, same as the rest of the DJ console today.
- Undo for delete.
- Any change to guest-facing reveal mechanics or the `questions_public` view.
- Guarding against edits to questions already revealed or answered in a live session — confirmed with the human partner this editor is used pre-session only, so no session-state locking is needed. If that assumption changes, revisit: `sessions.current_question_id` has a restrictive FK (delete would hard-fail) and `answers.question_id` cascades (delete would silently drop scored history).

## Anti-goals

- No generic CRUD/table library — stay consistent with the hand-rolled API-route + fetch pattern already used by `QueueControl.tsx`.
- No modal/dialog beyond the one delete-confirm dialog below — repo has none today; this introduces the first and only one, not a general dialog system.

## Constraints

- `correct_choice_index` must never reach guest-facing code paths; unaffected here since this only touches the DJ-side `questions` table reads/writes, not `questions_public`.
- All mutations must be scoped to the event's owning DJ, matching `requireDjOwnedEvent` (page-level) and the `requestBelongsToDj`-style ownership check (API-route-level) used by `app/api/requests/[requestId]/accept/route.ts`.
- `questions.order` already exists (`0001_init.sql`), but carries a non-deferrable `unique(event_id, "order")` constraint. Reordering/compacting means rewriting multiple rows' `order` in one go, which a naive sequential `UPDATE` would violate mid-swap (e.g. two rows trading positions 0 and 1 collide). **Needs a small migration** making that constraint `deferrable initially deferred`, so the reorder write can happen inside one transaction without intermediate violations. (Corrects the earlier "no migration needed" — that was wrong.)

## Approaches considered

- **A — expand-in-place edit pane per row.** Row list stays as-is; clicking Edit expands that row into a form inline, one open at a time. Lowest new-code cost, matches the no-modal convention exactly.
- **B — persistent left/right split.** List on the left, a standing edit-or-create form on the right; selecting a row loads it into the form, "+ New question" clears it to blank-create. Costs one new two-pane layout component.

**Picked: B** — chosen by the human partner specifically because it reads better for drag-to-reorder: the list stays visually stable and uninterrupted by any row expanding/collapsing while dragging.

## Decided

- **Drag library: dnd-kit** (`@dnd-kit/core` + `@dnd-kit/sortable`). No drag lib currently installed; dnd-kit is the maintained, accessible, idiomatic choice for React vertical-list reordering (react-beautiful-dnd is unmaintained). Used for both the question list (left pane) and the choice list (right pane, within the form).
- **Client component + API routes**, not server actions — reordering needs client-side drag state regardless, so the whole editor (create/edit/delete/reorder) is one `'use client'` component following the `QueueControl.tsx` shape: local state seeded from SSR props, per-question error state, optimistic UI, plain `fetch` calls to dedicated routes.
- **Question reorder persistence: on every drag-end**, one PATCH to the reorder route with the full new ordered id list (optimistic reorder in UI immediately, roll back on failure) — mirrors the immediate-persist feel of accept/reject in `QueueControl.tsx`. This one is independent of the autosave toggle (it's a structural action, not a form edit).
- **Choice reorder persistence:** follows the autosave toggle like any other field edit on the open question (see below) — it's part of that question's save, not an independent immediate write.
- **Autosave (global toggle):** when on, edits to the open question's form (text/choices/choice order/correct marker) are debounced (~1s idle) and PATCHed automatically; the "last saved Xs ago" label updates off the response. When off, the same PATCH only fires on an explicit Save click; Save is disabled until the form is dirty. Toggling autosave off mid-edit does not auto-fire a save of pending changes — the Save button takes over from whatever state the form is already in.
- **Delete confirmation:** a custom confirm dialog (this repo's first modal component) — the human partner asked for a dialog rather than the native `window.confirm()`, overriding the earlier default. Keep it minimal: a small centered panel with the question text, Cancel/Delete buttons, no animation library, dismissible via Cancel or Escape.
- **Order renumbering on delete:** after a delete, remaining questions' `order` values are compacted to `0..n-1` (reuse the same reorder write path) so gaps never accumulate.

## Data layer (`lib/db/questions.ts`)

Add, alongside the existing `createQuestion` / `listQuestionsForEvent` / etc.:

- `updateQuestion(questionId, { text, choices, correctChoiceIndex })`
- `deleteQuestion(questionId)`
- `reorderQuestions(eventId, orderedQuestionIds: string[])` — writes `order` = array index for each id, scoped to `eventId`.
- `questionBelongsToDj(questionId, djUserId)` — ownership check for the API routes, same shape as `requestBelongsToDj` in `lib/db/songRequests.ts`.

## API routes

All under the DJ, event-scoped, auth'd via `supabase.auth.getUser()` + `questionBelongsToDj`/event ownership, same as `app/api/requests/[requestId]/accept/route.ts`:

- `POST /api/dj/[eventId]/trivia/questions` — create.
- `PATCH /api/dj/[eventId]/trivia/questions/[questionId]` — update text/choices/correctChoiceIndex.
- `DELETE /api/dj/[eventId]/trivia/questions/[questionId]` — delete, then compact remaining order.
- `PATCH /api/dj/[eventId]/trivia/questions/reorder` — body is the full ordered id array; writes new `order` values.

## UI

`trivia/page.tsx` stays a thin server component: auth, `enabledApps` check, fetch `listQuestionsForEvent`, render a new client component (e.g. `TriviaQuestionEditor`) with the questions as props. That component owns:

- **Top bar:** autosave toggle (global) and a "last saved Xs ago" / "Saving…" / "Unsaved changes" status label, plus the Save button when autosave is off.
- **Left pane:** dnd-kit `SortableContext` list of questions (text only, truncated), each row selectable (loads into right pane) and with a Delete button that opens the confirm dialog. A "+ New question" affordance clears the right pane to a blank create form.
- **Right pane:** form with text input, a dnd-kit-sortable list of choice inputs (add/remove/reorder rows), a radio/selector marking the correct choice, and (when editing an existing question) a Delete button alongside Save.
- **Confirm dialog:** the new modal component, triggered by Delete; Cancel/Delete, closes on Cancel/Escape/backdrop click.
- Loading/error states per the `QueueControl.tsx` convention: disable the acting button while in flight, surface failures via `Alert`/`RowAlert`, roll back optimistic state on error.

## Migration

- `questions.order`'s `unique(event_id, "order")` constraint needs `ALTER TABLE questions ALTER CONSTRAINT <name> DEFERRABLE INITIALLY DEFERRED` (new migration file) so the reorder/compact write can swap multiple rows' order within one transaction.

## Left to the builder

- Exact Tailwind spacing/sizing for the two panes and the drag handle affordance.
- Exact copy for error/empty states.
- Whether the right pane shows a "no question selected" empty state or auto-selects the first question on load — builder's call, either is reasonable; auto-selecting the first question is a sensible default matching "something is always visible on load."
