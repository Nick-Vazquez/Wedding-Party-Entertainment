'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/browserClient'
import { TablePicker } from '@/components/TablePicker'
import { ChoiceButtons } from '@/components/ChoiceButtons'
import { TableSplit } from '@/components/TableSplit'
import { Button } from '@/components/ui/button'
import { useDeviceState, useVoterId } from '@/components/useDeviceState'
import { useAssignedSeat } from '@/components/useAssignedSeat'
import { useTableVotes } from '@/components/useTableVotes'
import { effectiveTable, manualPickFor } from '@/lib/domain/seating'
import { tableSplit } from '@/lib/domain/tableAnswers'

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
  const voterId = useVoterId(eventId, eventCode)
  const { votes, myChoice, cast, submitError } = useTableVotes({
    sessionId,
    questionId: currentQuestionId,
    // null until the picker or seat resolves; a valid manual pick never waits for the seat.
    tableId,
    voterId,
    status,
  })
  // C2/I3: correct answers this browser has learned by asking the reveal-gated
  // endpoint, keyed by questionId. Populated both for the live current question once
  // it's revealed, and (on load/reload) for every question the server already told us
  // was revealed via its persisted revealedAt — same pattern as DisplayClient.
  const [revealedAnswers, setRevealedAnswers] = useState<Record<string, number>>({})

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
      {/* A pick is compared against the seat, so none may happen before it loads. */}
      <Button
        variant="link"
        onClick={() => setChanging(true)}
        disabled={seatTableId === undefined}
        className="h-auto p-0"
      >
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
  const revealed = status === 'revealed'
  const split = tableSplit(votes ?? [], table.id, currentQuestion.id, currentQuestion.choices.length)

  return (
    <main className="mx-auto flex max-w-lg flex-col gap-4 p-4">
      {playingFor}
      <h1 className="text-xl font-semibold">{currentQuestion.text}</h1>
      <ChoiceButtons
        choices={currentQuestion.choices}
        // Before the reveal this marks your pick; after it, what the table answered.
        selectedIndex={revealed ? split.answer : myChoice}
        revealedIndex={revealedChoiceIndex}
        disabled={revealed || !voterId}
        onSelect={cast}
      />
      {myChoice !== null && !revealed && (
        <p className="text-sm text-muted-foreground">Answer submitted! You can change it until the reveal.</p>
      )}
      {votes && (
        <TableSplit
          tableLabel={table.label}
          choices={currentQuestion.choices}
          counts={split.counts}
          answer={split.answer}
          myChoice={myChoice}
        />
      )}
      {revealedChoiceIndex !== undefined && votes && split.answer !== null && (
        <p className="text-sm font-medium">
          {split.answer === revealedChoiceIndex ? 'Correct!' : 'Wrong!'} The correct answer was option{' '}
          {revealedChoiceIndex + 1}.
        </p>
      )}
      {revealedChoiceIndex !== undefined && votes && split.answer === null && (
        <p className="text-sm text-muted-foreground">
          Your table didn&apos;t answer this one — the correct answer was option {revealedChoiceIndex + 1}.
        </p>
      )}
      {submitError && <p className="text-sm text-destructive">Couldn&apos;t submit, try again.</p>}
    </main>
  )
}
