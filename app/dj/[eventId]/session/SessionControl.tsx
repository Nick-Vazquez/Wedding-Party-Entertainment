'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/browserClient'

type Question = { id: string; order: number; text: string; choices: string[]; correctChoiceIndex: number }
type Table = { id: string; label: string }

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

  const currentQuestion = questions.find((q) => q.id === currentQuestionId)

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
    </main>
  )
}
