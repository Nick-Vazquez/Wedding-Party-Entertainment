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

  async function next() {
    await fetch(`/api/sessions/${sessionId}/advance`, { method: 'POST', body: JSON.stringify({ eventId }) })
  }

  async function reveal() {
    await fetch(`/api/sessions/${sessionId}/reveal`, { method: 'POST' })
  }

  return (
    <main>
      <h1>Session: {status}</h1>
      {currentQuestion && <p>Current question: {currentQuestion.text}</p>}
      <button onClick={next}>Next question</button>
      <button onClick={reveal} disabled={!currentQuestion}>Reveal</button>
      <p>Tables: {tables.map((t) => t.label).join(', ')}</p>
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
