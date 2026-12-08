'use client'

import { useEffect, useState } from 'react'
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, ListIcon } from 'lucide-react'
import { createClient } from '@/lib/supabase/browserClient'
import { computeRevealedLeaderboard } from '@/lib/domain/leaderboard'
import { answeredTally } from '@/lib/domain/answeredTally'
import {
  previousTargetId,
  primaryAction,
  primaryLabel,
  questionListStatuses,
  skipTargetId,
  type QuestionListStatus,
  type SessionState,
  type SessionStatus,
  type StepQuestion,
} from '@/lib/domain/session'
import { AnswerTally } from '@/components/AnswerTally'
import { Leaderboard } from '@/components/Leaderboard'
import { useTableAnswers } from '@/components/useTableAnswers'
import { RowEditor, RowEditorLayout } from '@/components/patterns/RowEditor'
import { useTier } from '@/components/patterns/useTier'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { cn } from '@/lib/utils'

type Question = {
  id: string
  order: number
  text: string
  choices: string[]
  correctChoiceIndex: number
  revealedAt: string | null
}
type Table = { id: string; label: string }
type Pending = 'primary' | 'goto' | null

const STATUS_TEXT: Record<SessionStatus, string> = {
  pending: 'Not started',
  running: 'Live',
  revealed: 'Answer revealed',
  finished: 'Finished',
}

function withReveal(revealed: Set<string>, next: SessionState) {
  const id = next.status === 'revealed' ? next.currentQuestionId : null
  return id === null || revealed.has(id) ? revealed : new Set(revealed).add(id)
}

export default function SessionControl({
  sessionId,
  initialStatus,
  initialCurrentQuestionId,
  questions,
  tables,
}: {
  sessionId: string
  initialStatus: string
  initialCurrentQuestionId: string | null
  questions: Question[]
  tables: Table[]
}) {
  const [session, setSession] = useState<SessionState>({
    status: initialStatus as SessionStatus,
    currentQuestionId: initialCurrentQuestionId,
  })
  const answers = useTableAnswers(sessionId)
  const [revealedIds, setRevealedIds] = useState(() => new Set(questions.filter((q) => q.revealedAt).map((q) => q.id)))
  const [actionError, setActionError] = useState<string | null>(null)
  const [pending, setPending] = useState<Pending>(null)
  const [listOpen, setListOpen] = useState(false)
  const wide = useTier() === 'wide'

  function applySession(next: SessionState) {
    setSession(next)
    setRevealedIds((prev) => withReveal(prev, next))
  }

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`session-${sessionId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'sessions',
          filter: `id=eq.${sessionId}`,
        },
        (payload) => {
          const next = {
            status: payload.new.status,
            currentQuestionId: payload.new.current_question_id,
          }
          setSession(next)
          setRevealedIds((prev) => withReveal(prev, next))
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [sessionId])

  const sorted = [...questions].sort((a, b) => a.order - b.order)
  const steps: StepQuestion[] = sorted.map((q) => ({
    id: q.id,
    order: q.order,
    revealed: revealedIds.has(q.id),
  }))
  const currentIndex = sorted.findIndex((q) => q.id === session.currentQuestionId)
  const currentQuestion = sorted[currentIndex]
  const action = primaryAction(steps, session)
  const previousId = previousTargetId(steps, session)
  const skipId = skipTargetId(steps, session)
  const listStatuses = questionListStatuses(steps, session)

  const leaderboard = computeRevealedLeaderboard(
    tables,
    questions.map((q) => ({ ...q, revealed: revealedIds.has(q.id) })),
    answers
  )
  // Same helper as the display snapshot. Correctness only once the question is revealed.
  const tally = answeredTally(
    tables,
    answers,
    currentQuestion?.id ?? null,
    currentQuestion && session.status === 'revealed' ? currentQuestion.correctChoiceIndex : null
  )

  async function send(kind: Exclude<Pending, null>, path: string, body: unknown, failure: string) {
    if (pending) return false
    setActionError(null)
    setPending(kind)
    try {
      const response = await fetch(`/api/sessions/${sessionId}/${path}`, {
        method: 'POST',
        body: JSON.stringify(body),
      })
      // I5: the route fails loudly (e.g. a zero-row update under RLS, or another tab
      // moved the session first) instead of silently no-opping.
      if (!response.ok) {
        setActionError(failure)
        return false
      }
      const data = await response.json()
      if (data.session) applySession(data.session)
      return true
    } catch {
      setActionError(failure)
      return false
    } finally {
      setPending(null)
    }
  }

  const step = () => send('primary', 'advance', {}, 'Could not update the session. Try again.')
  const goTo = async (questionId: string) => {
    if (await send('goto', 'goto', { questionId }, 'Could not go to that question. Try again.')) setListOpen(false)
  }

  const questionList = (
    <QuestionList questions={sorted} statuses={listStatuses} disabled={pending !== null} onPick={goTo} />
  )

  return (
    <RowEditorLayout
      editorOpen={false}
      aside={
        <section aria-labelledby="questions-rail-heading" className="flex min-h-0 flex-col gap-2 rounded-lg border p-3">
          <h2 id="questions-rail-heading" className="text-sm font-semibold">
            Questions
          </h2>
          <div className="min-h-0 overflow-y-auto">{questionList}</div>
        </section>
      }
      editor={
        // S11: sheet on phone, overlay panel on desktop. At wide the list is the rail instead.
        <RowEditor open={listOpen && !wide} onClose={() => setListOpen(false)} title="Questions">
          {questionList}
        </RowEditor>
      }
      className="p-4"
    >
      <main className="flex flex-col gap-4 pb-28 lg:pb-0">
        <header className="flex items-baseline justify-between gap-3">
          <h1 className="text-lg font-semibold">
            {currentQuestion ? `Question ${currentIndex + 1} of ${sorted.length}` : 'Trivia'}
          </h1>
          <p className="flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground">
            {session.status === 'running' && <span aria-hidden className="size-2 rounded-full bg-destructive" />}
            {session.status === 'revealed' && <CheckIcon aria-hidden className="size-4" />}
            {STATUS_TEXT[session.status] ?? session.status}
          </p>
        </header>

        {currentQuestion ? (
          <p className="text-base">{currentQuestion.text}</p>
        ) : (
          <p className="text-sm text-muted-foreground">
            {session.status === 'finished'
              ? 'Pick a question from the list to resume.'
              : `${sorted.length} question${sorted.length === 1 ? '' : 's'} ready.`}
          </p>
        )}

        {currentQuestion && <AnswerTally tally={tally} />}

        {/* S15: the primary is fixed to the bottom on phone and inline from lg. */}
        <div className="fixed inset-x-0 bottom-0 z-10 border-t bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:static lg:border-0 lg:bg-transparent lg:p-0">
          <Button
            onClick={step}
            // I1: a stray tap after the round ends must not restart the quiz from Q1.
            disabled={action === 'none' || pending !== null}
            className="h-12 w-full text-base lg:w-auto lg:min-w-56"
          >
            {primaryLabel(action, pending === 'primary', sorted.length > 0)}
          </Button>
        </div>

        {/* Deliberate navigation: weaker style, never where the primary sits. */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => previousId && goTo(previousId)}
            disabled={!previousId || pending !== null}
          >
            <ChevronLeftIcon aria-hidden /> Previous
          </Button>
          <Button variant="outline" size="sm" onClick={() => setListOpen(true)} className="xl:hidden">
            <ListIcon aria-hidden /> Questions
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => skipId && goTo(skipId)}
            disabled={!skipId || pending !== null}
            className="ml-auto"
          >
            Skip <ChevronRightIcon aria-hidden />
          </Button>
        </div>

        {actionError && (
          <Alert variant="destructive">
            <AlertDescription>{actionError}</AlertDescription>
          </Alert>
        )}

        <h2 className="text-base font-semibold">Leaderboard</h2>
        <Leaderboard rows={leaderboard} />
      </main>
    </RowEditorLayout>
  )
}

const ROW_STATUS: Record<Exclude<QuestionListStatus, null>, string> = {
  current: 'Current',
  revealed: 'Revealed ✓',
  skipped: 'Skipped',
}

function QuestionList({
  questions,
  statuses,
  disabled,
  onPick,
}: {
  questions: Question[]
  statuses: Map<string, QuestionListStatus>
  disabled: boolean
  onPick: (questionId: string) => void
}) {
  if (questions.length === 0) return <p className="text-sm text-muted-foreground">No questions yet.</p>
  return (
    <ol aria-label="Questions" className="flex flex-col">
      {questions.map((q, i) => {
        const status = statuses.get(q.id) ?? null
        return (
          <li key={q.id}>
            <button
              type="button"
              onClick={() => onPick(q.id)}
              disabled={disabled}
              aria-current={status === 'current' ? 'step' : undefined}
              className={cn(
                'flex min-h-11 w-full items-start gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-muted disabled:opacity-60',
                status === 'current' && 'bg-muted font-medium'
              )}
            >
              <span className="w-6 shrink-0 text-muted-foreground tabular-nums">{i + 1}.</span>
              <span className="min-w-0 flex-1 line-clamp-2">{q.text}</span>
              {status && <span className="shrink-0 text-xs text-muted-foreground">{ROW_STATUS[status]}</span>}
            </button>
          </li>
        )
      })}
    </ol>
  )
}
