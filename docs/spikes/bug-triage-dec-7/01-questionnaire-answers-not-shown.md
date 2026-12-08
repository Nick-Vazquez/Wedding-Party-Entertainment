# 01 — Questionnaire answers not shown on DJ Planning tab

**Reported:** 2026-12-07, manual testing
**Status:** Fixed 2026-12-08 in the Planning workspace (ux-interactions Wave 2A, [implementation-log](../ux-interactions/implementation-log.md) D-42). Collapsed questionnaire rows show the couple's saved answer via `formatAnswer`; covered by `e2e/planning-workspace.spec.ts` (component test still blocked by D-3).

## Symptom

On the DJ Planning tab, questionnaire questions never show the couple's saved answer. Expected: when a question is not in edit mode and has a saved answer, the answer is displayed.

## Root cause

Missing feature, not a regression. Answer values never reach the client, and no component renders them.

- `app/dj/[eventId]/(tabs)/planning/page.tsx:75` passes only the keys: `answeredIds={Object.keys(questionnaire?.answers ?? {})}`. `getQuestionnaire` loads full `answers` (`lib/db/questionnaires.ts:43`), but the values are discarded here.
- `QuestionnaireSection.tsx` uses `answeredIds` only for the delete confirmation ("removes the couple's answer too") and the replace-template warning. It never receives the values, so it cannot pass them to `QuestionList`.
- `QuestionList.tsx`: each row's header renders label, type, and required flag. The `below` slot renders `QuestionEditor` when expanded and nothing otherwise. The collapsed state is where the answer should appear.

The B2 spec (`docs/superpowers/specs/2026-12-06-b2-client-questionnaire-design.md:116-117`) only describes the "Changes from the couple" diff panel. A read-only answer view was never specified.

## Why it can look intermittent

`ChangesPanel` lists only answers that differ from `applied_answers`. Before apply, answers are visible there as diffs. After the DJ applies them, they drop out of the panel, and no answer is visible anywhere in the DJ UI.

## Fix notes

- `Answer` is a 5-shape union (`lib/domain/questionnaire.ts:104`): `string`, `string[]`, `SongRef[]`, `{ song: SongRef | null; note: string }`, `AnnouncedPerson[]`. Rendering needs to branch on question type.
- `ChangesPanel.tsx:21` has a private `summarize(a: Answer)`. Lift it into `lib/domain` so the panel and the new display share one formatter.
- Data path: pass `answers: Answers` from `page.tsx` through `QuestionnaireSection` into `QuestionList`; render when `!expanded && answers[q.id] !== undefined`. Derive `answeredIds` from it and remove the separate prop.
- Answers for deleted or retyped questions are already dropped by `parseAnswers`, so no stale-shape handling is needed in the UI.

## Test gap

No test covers answer display in `QuestionList`. Add a component test: collapsed row shows the answer; expanded row shows the editor and hides the answer; no answer means nothing is rendered.
