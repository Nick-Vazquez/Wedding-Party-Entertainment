'use client'

import * as React from 'react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { formatAutosaveStatus } from '@/lib/domain/autosaveStatus'
import { validateQuestionDraft } from '@/lib/domain/questionValidation'
import { QuestionForm, type QuestionDraft } from './QuestionForm'
import { QuestionList } from './QuestionList'

export type InitialQuestion = {
  id: string
  order: number
  text: string
  choices: string[]
  correctChoiceIndex: number
}

const AUTOSAVE_DEBOUNCE_MS = 1000
const STATUS_TICK_MS = 5000

function blankDraft(): QuestionDraft {
  return { text: '', choices: ['', ''], correctChoiceIndex: null }
}

function draftOf(question: InitialQuestion): QuestionDraft {
  return {
    text: question.text,
    choices: [...question.choices],
    correctChoiceIndex: question.correctChoiceIndex,
  }
}

export function TriviaQuestionEditor({
  eventId,
  initialQuestions,
}: {
  eventId: string
  initialQuestions: InitialQuestion[]
}) {
  const [questions, setQuestions] = React.useState<InitialQuestion[]>(initialQuestions)
  const [selectedId, setSelectedId] = React.useState<string | null>(initialQuestions[0]?.id ?? null)
  const [draft, setDraft] = React.useState<QuestionDraft | null>(
    initialQuestions[0] ? draftOf(initialQuestions[0]) : null
  )
  const [autosaveOn, setAutosaveOn] = React.useState(true)
  const [isSaving, setIsSaving] = React.useState(false)
  const [isDirty, setIsDirty] = React.useState(false)
  const [lastSavedAt, setLastSavedAt] = React.useState<Date | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [now, setNow] = React.useState(() => new Date())
  // Bumped only on a real selection change, so the form remounts with fresh
  // internal choice-drag ids — but does NOT remount when a POST assigns an id to
  // the draft the user is actively typing in.
  const [formKey, setFormKey] = React.useState(0)

  // Pending autosave debounce timer. Held in a ref so it survives re-renders and
  // can be cancelled before a selection change lets it fire against a different
  // question than the one it was scheduled for.
  const debounceRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  // Identity of the latest draft, so a completing save can tell whether the user
  // has typed again since the snapshot it wrote.
  const latestDraftRef = React.useRef<QuestionDraft | null>(draft)
  // Reentrancy guard: never let two writes (especially two POSTs) overlap.
  const savingRef = React.useRef(false)
  // Selection session counter, bumped on every real selection change. Lets an
  // in-flight request tell "the user navigated away" (session changed) apart from
  // "the user kept typing in the same still-open draft" (session unchanged) —
  // a distinction draft identity cannot make.
  const selectionRef = React.useRef(0)

  const cancelPendingSave = React.useCallback(() => {
    if (debounceRef.current !== null) {
      clearTimeout(debounceRef.current)
      debounceRef.current = null
    }
  }, [])

  React.useEffect(() => cancelPendingSave, [cancelPendingSave])

  // Keep the "Last saved Xs ago" text advancing.
  React.useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), STATUS_TICK_MS)
    return () => clearInterval(interval)
  }, [])

  function handleSelect(id: string) {
    if (id === selectedId) return
    const question = questions.find((q) => q.id === id)
    if (!question) return
    applySelection(question)
  }

  function handleNew() {
    applySelection(null)
  }

  function handleDraftChange(next: QuestionDraft) {
    latestDraftRef.current = next
    setDraft(next)
    setIsDirty(true)
    setError(null)
  }

  /**
   * Write `snapshot` to `targetId` (or POST a new question when targetId is null).
   * Both are passed explicitly rather than read from state so a write can never
   * land against whatever happens to be selected by the time it runs.
   */
  const runSave = React.useCallback(
    async (targetId: string | null, snapshot: QuestionDraft) => {
      if (savingRef.current) return
      if (validateQuestionDraft(snapshot) !== null) return

      const session = selectionRef.current
      savingRef.current = true
      setIsSaving(true)
      setError(null)

      const body = JSON.stringify({
        text: snapshot.text,
        choices: snapshot.choices,
        correctChoiceIndex: snapshot.correctChoiceIndex,
      })

      try {
        if (targetId === null) {
          const res = await fetch(`/api/dj/${eventId}/trivia/questions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body,
          })
          if (!res.ok) throw new Error('create failed')
          const { id } = (await res.json()) as { id: string }

          setQuestions((prev) => [
            ...prev,
            {
              id,
              order: prev.length,
              text: snapshot.text,
              choices: snapshot.choices,
              correctChoiceIndex: snapshot.correctChoiceIndex as number,
            },
          ])
          // Adopt the new id unless the user navigated to a different question
          // while the create was in flight. Deliberately keyed on the selection
          // session, NOT on draft identity: if they simply kept typing in this
          // same still-open draft we MUST still adopt the id, otherwise the
          // follow-up write would POST again and create a duplicate row.
          setSelectedId((prev) => (prev === null && selectionRef.current === session ? id : prev))
        } else {
          const res = await fetch(`/api/dj/${eventId}/trivia/questions/${targetId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body,
          })
          if (!res.ok) throw new Error('update failed')

          setQuestions((prev) =>
            prev.map((q) =>
              q.id === targetId
                ? {
                    ...q,
                    text: snapshot.text,
                    choices: snapshot.choices,
                    correctChoiceIndex: snapshot.correctChoiceIndex as number,
                  }
                : q
            )
          )
        }

        setLastSavedAt(new Date())
        setNow(new Date())
        // Stay dirty if the user kept typing while this write was in flight.
        setIsDirty((prev) => (latestDraftRef.current === snapshot ? false : prev))
      } catch {
        // Only report the failure against the draft that actually failed. If the
        // user has moved on, marking the now-open draft dirty and erroring on it
        // would misattribute A's failure to B.
        if (latestDraftRef.current === snapshot) {
          setIsDirty(true)
          setError('Could not save this question. Your changes are still here — try again.')
        }
      } finally {
        savingRef.current = false
        setIsSaving(false)
      }
    },
    [eventId]
  )

  /**
   * Point the editor at a question (or at a blank new-question draft when null).
   *
   * I1: if the outgoing draft had unsaved changes, FLUSH them rather than
   * dropping them. `runSave` takes its target and content explicitly, so the
   * flushed write provably lands on the question being left, never the one being
   * opened — which makes flushing strictly better than the old discard (that
   * silently lost the edit, on both the autosave-debounce and manual-save paths).
   *
   * `flushPending: false` is for the delete path, where the outgoing draft's
   * question is about to stop existing and a PATCH would race the DELETE.
   */
  const applySelection = React.useCallback(
    (question: InitialQuestion | null, { flushPending = true }: { flushPending?: boolean } = {}) => {
      const pendingTargetId = selectedId
      const pendingSnapshot = draft
      const shouldFlush = flushPending && isDirty && pendingSnapshot !== null
      cancelPendingSave()
      // Fire before bumping selectionRef so the in-flight write still sees its
      // own session and, for a create, can adopt the new id if it is still open.
      if (shouldFlush) void runSave(pendingTargetId, pendingSnapshot)

      selectionRef.current += 1
      const next = question ? draftOf(question) : blankDraft()
      latestDraftRef.current = next
      setSelectedId(question?.id ?? null)
      setDraft(next)
      setIsDirty(false)
      setError(null)
      setFormKey((k) => k + 1)
    },
    [cancelPendingSave, selectedId, draft, isDirty, runSave]
  )

  function handleManualSave() {
    cancelPendingSave()
    if (draft === null) return
    void runSave(selectedId, draft)
  }

  // Autosave debounce. Gated on `isDirty`, so merely switching questions (which
  // replaces `draft` and resets `isDirty`) never schedules a write.
  React.useEffect(() => {
    if (!autosaveOn || !isDirty || isSaving || draft === null) return
    if (validateQuestionDraft(draft) !== null) return

    const targetId = selectedId
    const snapshot = draft
    debounceRef.current = setTimeout(() => {
      debounceRef.current = null
      void runSave(targetId, snapshot)
    }, AUTOSAVE_DEBOUNCE_MS)

    return cancelPendingSave
  }, [autosaveOn, isDirty, isSaving, draft, selectedId, runSave, cancelPendingSave])

  async function handleDelete(id: string) {
    cancelPendingSave()

    const prevQuestions = questions
    const index = prevQuestions.findIndex((q) => q.id === id)
    if (index === -1) return

    const remaining = prevQuestions
      .filter((q) => q.id !== id)
      .map((q, i) => ({ ...q, order: i }))

    setQuestions(remaining)
    setError(null)

    const wasSelected = id === selectedId
    if (wasSelected) {
      // Never leave the form bound to a question that no longer exists.
      // flushPending: false — the outgoing draft belongs to the question being
      // deleted, so flushing it would race a PATCH against this DELETE.
      applySelection(remaining[index] ?? remaining[index - 1] ?? null, { flushPending: false })
    }

    // Captured AFTER the reassignment above, so it represents the post-delete
    // selection. Any further change means the user navigated on their own.
    const session = selectionRef.current

    try {
      const res = await fetch(`/api/dj/${eventId}/trivia/questions/${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('delete failed')
    } catch {
      setQuestions(prevQuestions)
      // Only restore the selection if the user hasn't navigated since. Otherwise
      // yanking them back to the un-deleted question would discard edits they've
      // since made elsewhere.
      if (wasSelected && selectionRef.current === session) {
        applySelection(prevQuestions[index], { flushPending: false })
      }
      setError('Could not delete this question. Nothing was removed.')
    }
  }

  async function handleReorder(orderedIds: string[]) {
    const prevQuestions = questions
    const byId = new Map(prevQuestions.map((q) => [q.id, q]))
    const reordered: InitialQuestion[] = []
    orderedIds.forEach((id) => {
      const q = byId.get(id)
      if (q) reordered.push({ ...q, order: reordered.length })
    })
    if (reordered.length !== prevQuestions.length) return

    setQuestions(reordered)
    setError(null)

    try {
      const res = await fetch(`/api/dj/${eventId}/trivia/questions/reorder`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedQuestionIds: orderedIds }),
      })
      if (!res.ok) throw new Error('reorder failed')
    } catch {
      setQuestions(prevQuestions)
      setError('Could not save the new question order.')
    }
  }

  const status = formatAutosaveStatus({ isSaving, isDirty, lastSavedAt, now })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <input
            id="trivia-autosave"
            type="checkbox"
            className="size-4"
            checked={autosaveOn}
            onChange={(e) => {
              cancelPendingSave()
              setAutosaveOn(e.target.checked)
            }}
          />
          <Label htmlFor="trivia-autosave">Autosave</Label>
        </div>
        <span aria-live="polite" className="text-sm text-muted-foreground">
          {status}
        </span>
        {!autosaveOn && (
          <Button
            type="button"
            size="sm"
            className="ml-auto"
            disabled={!isDirty || isSaving || draft === null || validateQuestionDraft(draft) !== null}
            onClick={handleManualSave}
          >
            Save
          </Button>
        )}
      </div>

      {error !== null && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 md:grid-cols-[minmax(12rem,20rem)_1fr]">
        <QuestionList
          questions={questions.map((q) => ({ id: q.id, text: q.text }))}
          selectedId={selectedId}
          onSelect={handleSelect}
          onReorder={handleReorder}
          onDelete={handleDelete}
          onNew={handleNew}
        />

        {draft === null ? (
          <p className="text-sm text-muted-foreground">
            Select a question, or add a new one, to start editing.
          </p>
        ) : (
          <QuestionForm
            key={formKey}
            draft={draft}
            onChange={handleDraftChange}
            onSave={handleManualSave}
            onDelete={selectedId ? () => void handleDelete(selectedId) : undefined}
            hideSave={autosaveOn}
            saveDisabled={isSaving || validateQuestionDraft(draft) !== null || !isDirty}
            saveLabel={selectedId ? 'Save' : 'Add question'}
          />
        )}
      </div>
    </div>
  )
}
