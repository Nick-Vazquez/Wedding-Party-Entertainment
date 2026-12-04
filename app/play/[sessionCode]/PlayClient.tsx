'use client'

import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/browserClient'
import { TablePicker } from '@/components/TablePicker'
import { ChoiceButtons } from '@/components/ChoiceButtons'
import { Button } from '@/components/ui/button'
import { useDeviceState } from '@/components/useDeviceState'
import { useAssignedSeat } from '@/components/useAssignedSeat'
import { effectiveTable, manualPickFor } from '@/lib/domain/seating'

type Question = { id: string; text: string; choices: string[]; revealedAt: string | null }
type Table = { id: string; label: string }

export default function PlayClient({
  eventId,
  eventCode,
  sessionId,
  initialStatus,
  initialCurrentQuestionId,
  questions,
  tables,
}: {
  eventId: string
  eventCode: string
  sessionId: string
  initialStatus: string
  initialCurrentQuestionId: string | null
  questions: Question[]
  tables: Table[]
}) {
  const { state: device, update } = useDeviceState(eventId, eventCode)
  const seatTableId = useAssignedSeat(eventCode, device?.guestId ?? null)
  const table = effectiveTable(tables, device?.tableId ?? null, seatTableId ?? null)
  const tableId = table?.id ?? null
  // "Change" only opens the picker: nothing is stored until a table is picked.
  const [changing, setChanging] = useState(false)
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
    update({ tableId: manualPickFor(id, seatTableId ?? null) })
    setChanging(false)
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

  // Wait for the seat before showing the picker, so a seated guest never sees it.
  // A valid manual pick needs no seat to proceed.
  if (!device || (!table && seatTableId === undefined))
    return (
      <main className="mx-auto flex max-w-lg flex-col gap-4 p-4">
        <p className="text-sm text-muted-foreground">Loading...</p>
      </main>
    )

  if (!table || changing) {
    return (
      <main className="mx-auto flex max-w-lg flex-col gap-4 p-4">
        <h1 className="text-xl font-semibold">Pick your table</h1>
        {tables.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No tables have been set up for this event yet. Ask your DJ to add tables, then refresh.
          </p>
        ) : (
          <TablePicker tables={tables} onPick={joinTable} />
        )}
        {table && (
          <Button variant="ghost" onClick={() => setChanging(false)} className="self-start">
            Cancel
          </Button>
        )}
      </main>
    )
  }

  if (status === 'finished')
    return (
      <main className="mx-auto flex max-w-lg flex-col gap-4 p-4">
        <p className="text-sm text-muted-foreground">Trivia is over. Thanks for playing!</p>
      </main>
    )

  const playingFor = (
    <p className="flex items-center gap-1 text-sm text-muted-foreground">
      Playing for {table.label} ·
      <Button variant="link" onClick={() => setChanging(true)} className="h-auto p-0">
        Change
      </Button>
    </p>
  )

  const currentQuestion = questions.find((q) => q.id === currentQuestionId)

  if (status === 'pending' || !currentQuestion)
    return (
      <main className="mx-auto flex max-w-lg flex-col gap-4 p-4">
        {playingFor}
        <p className="text-sm text-muted-foreground">
          You&apos;re in! Hang tight — the DJ will start the first question soon.
        </p>
      </main>
    )

  const revealedChoiceIndex = status === 'revealed' ? revealedAnswers[currentQuestion.id] : undefined
  const isCorrect = revealedChoiceIndex !== undefined && selectedChoice === revealedChoiceIndex

  return (
    <main className="mx-auto flex max-w-lg flex-col gap-4 p-4">
      {playingFor}
      <h1 className="text-xl font-semibold">{currentQuestion.text}</h1>
      <ChoiceButtons
        choices={currentQuestion.choices}
        selectedIndex={selectedChoice}
        revealedIndex={revealedChoiceIndex}
        onSelect={submitAnswer}
      />
      {selectedChoice !== null && revealedChoiceIndex === undefined && (
        <p className="text-sm text-muted-foreground">Answer submitted!</p>
      )}
      {revealedChoiceIndex !== undefined && selectedChoice !== null && (
        <p className="text-sm font-medium">
          {isCorrect ? 'Correct!' : 'Wrong!'} The correct answer was option {revealedChoiceIndex + 1}.
        </p>
      )}
      {revealedChoiceIndex !== undefined && selectedChoice === null && (
        <p className="text-sm text-muted-foreground">
          You didn&apos;t answer this one — the correct answer was option {revealedChoiceIndex + 1}.
        </p>
      )}
      {submitError && <p className="text-sm text-destructive">Couldn&apos;t submit, try again.</p>}
    </main>
  )
}
