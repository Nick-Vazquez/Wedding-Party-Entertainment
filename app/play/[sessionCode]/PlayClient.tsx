'use client'

import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/browserClient'

type Question = { id: string; text: string; choices: string[]; revealedAt: string | null }
type Table = { id: string; label: string }

// I8: scope the localStorage key per event so a device that played a previous event
// doesn't silently skip the table picker and attribute new answers to a table from a
// different event.
function tableStorageKey(eventId: string) {
  return `tableId:${eventId}`
}

export default function PlayClient({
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
  const [tableId, setTableId] = useState<string | null>(
    () => (typeof window !== 'undefined' ? window.localStorage.getItem(tableStorageKey(eventId)) : null)
  )
  const [status, setStatus] = useState(initialStatus)
  const [currentQuestionId, setCurrentQuestionId] = useState(initialCurrentQuestionId)
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null)
  const [submitError, setSubmitError] = useState(false)
  // C2/I3: correct answers this browser has learned by asking the reveal-gated
  // endpoint, keyed by questionId. Populated both for the live current question once
  // it's revealed, and (on load/reload) for every question the server already told us
  // was revealed via its persisted revealedAt — same pattern as DisplayClient.
  const [revealedAnswers, setRevealedAnswers] = useState<Record<string, number>>({})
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

  function fetchCorrectAnswer(questionId: string) {
    fetch(`/api/questions/${questionId}/correct-answer`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!data) return
        setRevealedAnswers((prev) => ({ ...prev, [questionId]: data.correctChoiceIndex }))
      })
      .catch(() => {})
  }

  // I3: on load, recover the answer key for every question the server already knows
  // was revealed (persisted revealedAt), so a guest who refreshes mid-event or joins
  // late still sees correct/wrong for past reveals, not just the live one.
  useEffect(() => {
    questions.forEach((q) => {
      if (q.revealedAt) fetchCorrectAnswer(q.id)
    })
    // Intentionally run once on mount — `questions` is a stable server-provided prop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // C2: fetch the correct answer for the live current question as soon as the DJ
  // reveals it, so /play can show correct/wrong feedback, matching /display.
  useEffect(() => {
    if (status !== 'revealed' || !currentQuestionId) return
    if (currentQuestionId in revealedAnswers) return
    fetchCorrectAnswer(currentQuestionId)
  }, [status, currentQuestionId, revealedAnswers])

  function joinTable(id: string) {
    window.localStorage.setItem(tableStorageKey(eventId), id)
    setTableId(id)
  }

  function changeTable() {
    window.localStorage.removeItem(tableStorageKey(eventId))
    setTableId(null)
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
        {tables.length === 0 ? (
          <p>No tables have been set up for this event yet. Ask your DJ to add tables, then refresh.</p>
        ) : (
          <ul>
            {tables.map((t) => (
              <li key={t.id}><button onClick={() => joinTable(t.id)}>{t.label}</button></li>
            ))}
          </ul>
        )}
      </main>
    )
  }

  if (status === 'finished') return <main><p>Trivia is over. Thanks for playing!</p></main>

  const currentQuestion = questions.find((q) => q.id === currentQuestionId)

  if (status === 'pending' || !currentQuestion) {
    return <main><p>You&apos;re in! Hang tight — the DJ will start the first question soon.</p></main>
  }

  const revealedChoiceIndex = status === 'revealed' ? revealedAnswers[currentQuestion.id] : undefined
  const isCorrect = revealedChoiceIndex !== undefined && selectedChoice === revealedChoiceIndex

  return (
    <main>
      <h1>{currentQuestion.text}</h1>
      {currentQuestion.choices.map((choice, index) => (
        <button
          key={index}
          onClick={() => submitAnswer(index)}
          disabled={selectedChoice !== null || revealedChoiceIndex !== undefined}
        >
          {choice}
        </button>
      ))}
      {selectedChoice !== null && revealedChoiceIndex === undefined && <p>Answer submitted!</p>}
      {revealedChoiceIndex !== undefined && selectedChoice !== null && (
        <p>{isCorrect ? 'Correct!' : 'Wrong!'} The correct answer was option {revealedChoiceIndex + 1}.</p>
      )}
      {revealedChoiceIndex !== undefined && selectedChoice === null && (
        <p>You didn&apos;t answer this one — the correct answer was option {revealedChoiceIndex + 1}.</p>
      )}
      {submitError && <p>Couldn&apos;t submit, try again.</p>}
      <p><button onClick={changeTable}>Change table</button></p>
    </main>
  )
}
