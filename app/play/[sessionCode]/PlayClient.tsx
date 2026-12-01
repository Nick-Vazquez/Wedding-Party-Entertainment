'use client'

import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/browserClient'

type Question = { id: string; text: string; choices: string[] }
type Table = { id: string; label: string }

export default function PlayClient({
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
  const [tableId, setTableId] = useState<string | null>(
    () => (typeof window !== 'undefined' ? window.localStorage.getItem('tableId') : null)
  )
  const [status, setStatus] = useState(initialStatus)
  const [currentQuestionId, setCurrentQuestionId] = useState(initialCurrentQuestionId)
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null)
  const [submitError, setSubmitError] = useState(false)
  const currentQuestionIdRef = useRef(currentQuestionId)

  useEffect(() => {
    currentQuestionIdRef.current = currentQuestionId
  }, [currentQuestionId])

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`session-${sessionId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'sessions', filter: `id=eq.${sessionId}` }, (payload) => {
        const nextQuestionId = payload.new.current_question_id
        setStatus(payload.new.status)
        setCurrentQuestionId(nextQuestionId)
        // Only clear the guest's answer state when the question actually changes —
        // a reveal (status change with the same current_question_id) must not
        // re-enable the choice buttons for a question already being revealed.
        if (nextQuestionId !== currentQuestionIdRef.current) {
          setSelectedChoice(null)
          setSubmitError(false)
        }
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [sessionId])

  function joinTable(id: string) {
    window.localStorage.setItem('tableId', id)
    setTableId(id)
  }

  async function submitAnswer(choiceIndex: number) {
    if (!tableId || !currentQuestionId) return
    setSubmitError(false)
    try {
      const response = await fetch('/api/answers', {
        method: 'POST',
        body: JSON.stringify({ sessionId, questionId: currentQuestionId, tableId, choiceIndex }),
      })
      if (!response.ok) throw new Error('request failed')
      setSelectedChoice(choiceIndex)
    } catch {
      setSubmitError(true)
    }
  }

  if (!tableId) {
    return (
      <main>
        <h1>Pick your table</h1>
        <ul>
          {tables.map((t) => (
            <li key={t.id}><button onClick={() => joinTable(t.id)}>{t.label}</button></li>
          ))}
        </ul>
      </main>
    )
  }

  const currentQuestion = questions.find((q) => q.id === currentQuestionId)

  if (status === 'pending' || !currentQuestion) return <main><p>Waiting for the DJ to start...</p></main>
  if (status === 'finished') return <main><p>Trivia is over. Thanks for playing!</p></main>

  return (
    <main>
      <h1>{currentQuestion.text}</h1>
      {currentQuestion.choices.map((choice, index) => (
        <button key={index} onClick={() => submitAnswer(index)} disabled={selectedChoice !== null}>
          {choice}
        </button>
      ))}
      {selectedChoice !== null && <p>Answer submitted!</p>}
      {submitError && <p>Couldn&apos;t submit, try again.</p>}
    </main>
  )
}
