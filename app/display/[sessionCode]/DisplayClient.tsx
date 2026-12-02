'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/browserClient'
import { computeLeaderboard } from '@/lib/domain/leaderboard'
import { AnswerTally } from '@/components/AnswerTally'
import { Leaderboard } from '@/components/Leaderboard'

type Question = { id: string; text: string; choices: string[]; revealedAt: string | null }
type Table = { id: string; label: string }
type Answer = { tableId: string; questionId: string; choiceIndex: number }

// Sentinel used for questions whose correct answer this browser doesn't know yet.
// It can never equal a real choiceIndex, so computeLeaderboard naturally excludes
// those answers from the running tally until the DJ reveals them.
const UNKNOWN_CORRECT_CHOICE_INDEX = -1

export default function DisplayClient({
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
  const [status, setStatus] = useState(initialStatus)
  const [currentQuestionId, setCurrentQuestionId] = useState(initialCurrentQuestionId)
  const [answers, setAnswers] = useState<Answer[]>([])
  // Correct answers this browser has learned by asking the reveal-gated endpoint,
  // keyed by questionId. Only ever populated after the DJ reveals a question — never
  // fetched speculatively, never derived from the initial page payload.
  const [revealedAnswers, setRevealedAnswers] = useState<Record<string, number>>({})

  // I4 (display): seed the answer tally/leaderboard from the DB on mount — a page
  // reload, TV reboot, or re-opening the display URL mid-event otherwise has no
  // answers at all until the next realtime event arrives, showing every table at
  // zero even though the DB has the real history. The realtime subscription below
  // still handles all incremental updates afterward; this only sets initial state.
  useEffect(() => {
    let cancelled = false
    fetch(`/api/sessions/${sessionId}/answers`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (cancelled || !data) return
        setAnswers(data.answers)
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [sessionId])

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`display-${sessionId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'sessions', filter: `id=eq.${sessionId}` }, (payload) => {
        setStatus(payload.new.status)
        setCurrentQuestionId(payload.new.current_question_id)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'answers', filter: `session_id=eq.${sessionId}` }, (payload) => {
        const row = payload.new as { table_id: string; question_id: string; choice_index: number }
        setAnswers((prev) => [
          ...prev.filter((a) => !(a.tableId === row.table_id && a.questionId === row.question_id)),
          { tableId: row.table_id, questionId: row.question_id, choiceIndex: row.choice_index },
        ])
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [sessionId])

  // Only fetch the answer key once a question is actually revealed, and only once per
  // question. Never runs before status === 'revealed', so the correct answer is never
  // requested (let alone rendered) ahead of the DJ's reveal click.
  useEffect(() => {
    if (status !== 'revealed' || !currentQuestionId) return
    if (currentQuestionId in revealedAnswers) return

    let cancelled = false
    fetch(`/api/questions/${currentQuestionId}/correct-answer`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (cancelled || !data) return
        setRevealedAnswers((prev) => ({ ...prev, [currentQuestionId]: data.correctChoiceIndex }))
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [status, currentQuestionId, revealedAnswers])

  // I3: recover the answer key for every question the server already knows was
  // revealed (persisted revealedAt) on load/reload — otherwise a display that
  // reconnects after the live reveal event (TV reboot, browser refresh, re-opening
  // the URL for the finale) has no way to recover past reveals and the leaderboard
  // permanently shows every table at 0.
  useEffect(() => {
    questions.forEach((q) => {
      if (!q.revealedAt) return
      fetch(`/api/questions/${q.id}/correct-answer`)
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          if (!data) return
          setRevealedAnswers((prev) => (q.id in prev ? prev : { ...prev, [q.id]: data.correctChoiceIndex }))
        })
        .catch(() => {})
    })
    // Intentionally run once on mount — `questions` is a stable server-provided prop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const currentQuestion = questions.find((q) => q.id === currentQuestionId)
  const tally = tables.map((t) => ({
    label: t.label,
    hasAnswered: answers.some((a) => a.tableId === t.id && a.questionId === currentQuestionId),
  }))

  const scoringQuestions = questions.map((q) => ({
    id: q.id,
    correctChoiceIndex: revealedAnswers[q.id] ?? UNKNOWN_CORRECT_CHOICE_INDEX,
  }))
  const leaderboard = computeLeaderboard(tables, scoringQuestions, answers)

  const revealedChoiceIndex = currentQuestionId ? revealedAnswers[currentQuestionId] : undefined

  return (
    <main className="min-h-screen bg-background p-12">
      {status === 'pending' && <p className="text-4xl font-semibold">Get ready...</p>}
      {currentQuestion && status !== 'finished' && (
        <>
          <h1 className="text-5xl font-bold tracking-tight">{currentQuestion.text}</h1>
          <div className="mt-8">
            <AnswerTally tally={tally} size="display" />
          </div>
          {status === 'revealed' && revealedChoiceIndex !== undefined && (
            <p className="mt-6 text-4xl font-bold text-primary">
              Correct answer: option {revealedChoiceIndex + 1}
            </p>
          )}
        </>
      )}
      <h2 className="mt-12 text-4xl font-bold tracking-tight">Leaderboard</h2>
      <div className="mt-4">
        <Leaderboard rows={leaderboard} size="display" />
      </div>
    </main>
  )
}
