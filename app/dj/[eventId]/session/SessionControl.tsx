'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/browserClient'
import { computeLeaderboard } from '@/lib/domain/leaderboard'

type Question = { id: string; order: number; text: string; choices: string[]; correctChoiceIndex: number }
type Table = { id: string; label: string }
type Answer = { tableId: string; questionId: string; choiceIndex: number }

export default function SessionControl({
  eventId,
  sessionId,
  initialStatus,
  initialCurrentQuestionId,
  questions,
  tables,
}: {
  eventId: string
  sessionId: string
  initialStatus: string
  initialCurrentQuestionId: string | null
  questions: Question[]
  tables: Table[]
}) {
  const [status, setStatus] = useState(initialStatus)
  const [currentQuestionId, setCurrentQuestionId] = useState(initialCurrentQuestionId)
  const [answers, setAnswers] = useState<Answer[]>([])
  const [actionError, setActionError] = useState<string | null>(null)
  const [pendingAction, setPendingAction] = useState<'next' | 'reveal' | null>(null)

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`session-${sessionId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'sessions', filter: `id=eq.${sessionId}` }, (payload) => {
        setStatus(payload.new.status)
        setCurrentQuestionId(payload.new.current_question_id)
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [sessionId])

  useEffect(() => {
    async function fetchAnswers() {
      const response = await fetch(`/api/sessions/${sessionId}/answers`)
      if (!response.ok) return
      const { answers: fetched } = await response.json()
      setAnswers(fetched)
    }

    fetchAnswers()

    const supabase = createClient()
    const channel = supabase
      .channel(`session-${sessionId}-answers`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'answers', filter: `session_id=eq.${sessionId}` }, () => {
        fetchAnswers()
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [sessionId])

  const currentQuestion = questions.find((q) => q.id === currentQuestionId)
  const leaderboard = computeLeaderboard(tables, questions, answers)
  // I4: live per-table tally, same shape as DisplayClient's — the answer data is
  // already fetched and subscribed to above.
  const tally = tables.map((t) => ({
    label: t.label,
    hasAnswered: answers.some((a) => a.tableId === t.id && a.questionId === currentQuestionId),
  }))

  async function next() {
    if (pendingAction) return
    setActionError(null)
    setPendingAction('next')
    try {
      const response = await fetch(`/api/sessions/${sessionId}/advance`, { method: 'POST', body: JSON.stringify({ eventId }) })
      // I5: the route can fail (e.g. an expired DJ session cookie means the update
      // matched zero rows under RLS) — surface that instead of silently no-opping.
      if (!response.ok) setActionError('Could not advance to the next question. Try again.')
    } finally {
      setPendingAction(null)
    }
  }

  async function reveal() {
    if (pendingAction) return
    setActionError(null)
    setPendingAction('reveal')
    try {
      const response = await fetch(`/api/sessions/${sessionId}/reveal`, { method: 'POST' })
      if (!response.ok) setActionError('Could not reveal the answer. Try again.')
    } finally {
      setPendingAction(null)
    }
  }

  return (
    <main>
      <h1>Session: {status}</h1>
      {currentQuestion && <p>Current question: {currentQuestion.text}</p>}
      {/* I1: a stray click after the round ends must not restart the quiz from Q1. */}
      <button onClick={next} disabled={status === 'finished' || pendingAction !== null}>
        {pendingAction === 'next' ? 'Advancing…' : 'Next question'}
      </button>
      <button onClick={reveal} disabled={!currentQuestion || pendingAction !== null}>
        {pendingAction === 'reveal' ? 'Revealing…' : 'Reveal'}
      </button>
      {actionError && <p role="alert">{actionError}</p>}
      <p>Tables: {tables.map((t) => t.label).join(', ')}</p>
      {currentQuestion && (
        <>
          <h2>Table answers</h2>
          <p>{tally.filter((t) => t.hasAnswered).length} / {tally.length} tables have answered</p>
          <ul>
            {tally.map((t) => (
              <li key={t.label}>{t.label}: {t.hasAnswered ? 'answered' : 'not yet'}</li>
            ))}
          </ul>
        </>
      )}
      <h2>Leaderboard</h2>
      <ol>
        {leaderboard.map((entry) => (
          <li key={entry.tableId}>
            #{entry.rank} {entry.label} — {entry.correctCount} correct
          </li>
        ))}
      </ol>
    </main>
  )
}
