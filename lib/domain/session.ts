// Trivia session transitions (ux-interactions doc 04, D1/D2). Pure: the server
// computes the next state from what's in the database, never from client state.

export type SessionStatus = 'pending' | 'running' | 'revealed' | 'finished'
export type SessionState = {
  status: SessionStatus
  currentQuestionId: string | null
}
export type StepQuestion = { id: string; order: number; revealed: boolean }
/** `reveal`: also persist questions.revealed_at on the landing question. */
export type Transition = SessionState & { reveal: boolean }
export type PrimaryAction = 'start' | 'reveal' | 'next' | 'finish' | 'none'

function sorted(questions: StepQuestion[]) {
  return [...questions].sort((a, b) => a.order - b.order)
}

function indexOf(questions: StepQuestion[], id: string | null) {
  return id === null ? -1 : questions.findIndex((q) => q.id === id)
}

// Landing rule (D2): a revealed question stays view-only, so nobody re-votes on it.
function land(question: StepQuestion): Transition {
  return {
    status: question.revealed ? 'revealed' : 'running',
    currentQuestionId: question.id,
    reveal: false,
  }
}

export function primaryAction(questions: StepQuestion[], state: SessionState): PrimaryAction {
  // I1: finished is sticky for the primary button; a stray tap can't restart from Q1.
  if (state.status === 'finished') return 'none'
  const list = sorted(questions)
  const index = indexOf(list, state.currentQuestionId)
  if (state.status === 'pending' || index === -1) return list.length ? 'start' : 'none'
  if (state.status === 'running') return 'reveal'
  return index === list.length - 1 ? 'finish' : 'next'
}

export function primaryStep(questions: StepQuestion[], state: SessionState): Transition | null {
  const list = sorted(questions)
  const index = indexOf(list, state.currentQuestionId)
  switch (primaryAction(questions, state)) {
    case 'start':
      return land(list[0])
    case 'reveal':
      return {
        status: 'revealed',
        currentQuestionId: state.currentQuestionId,
        reveal: true,
      }
    case 'next':
      return land(list[index + 1])
    case 'finish':
      return { status: 'finished', currentQuestionId: null, reveal: false }
    case 'none':
      return null
  }
}

/** Jump to any question of the event (D2), from any state, including `finished`. */
export function goTo(questions: StepQuestion[], targetId: string): Transition | null {
  const target = questions.find((q) => q.id === targetId)
  return target ? land(target) : null
}

/** From `finished`, Previous lands on the last question. */
export function previousTargetId(questions: StepQuestion[], state: SessionState): string | null {
  const list = sorted(questions)
  if (state.status === 'finished') return list.at(-1)?.id ?? null
  const index = indexOf(list, state.currentQuestionId)
  return index > 0 ? list[index - 1].id : null
}

/** Skip moves on without revealing. There's nothing to skip to from the last question. */
export function skipTargetId(questions: StepQuestion[], state: SessionState): string | null {
  if (state.status === 'finished' || state.status === 'pending') return null
  const list = sorted(questions)
  const index = indexOf(list, state.currentQuestionId)
  return index === -1 ? null : (list[index + 1]?.id ?? null)
}

const LABELS: Record<PrimaryAction, { idle: string; pending: string }> = {
  start: { idle: 'Start trivia', pending: 'Starting…' },
  reveal: { idle: 'Reveal answer', pending: 'Revealing…' },
  next: { idle: 'Next question', pending: 'Loading…' },
  finish: { idle: 'Finish trivia', pending: 'Finishing…' },
  none: { idle: 'Trivia finished', pending: 'Trivia finished' },
}

// S15: the label says what the button will do, never the current state.
export function primaryLabel(action: PrimaryAction, pending = false, hasQuestions = true): string {
  if (action === 'none' && !hasQuestions) return 'No questions yet'
  return pending ? LABELS[action].pending : LABELS[action].idle
}

export type QuestionListStatus = 'current' | 'revealed' | 'skipped' | null

/** Row status for the question list: "Skipped" is before the current one and unrevealed. */
export function questionListStatuses(questions: StepQuestion[], state: SessionState): Map<string, QuestionListStatus> {
  const list = sorted(questions)
  const index = state.status === 'finished' ? list.length : indexOf(list, state.currentQuestionId)
  return new Map(
    list.map((q, i) => {
      if (i === index) return [q.id, 'current']
      if (q.revealed) return [q.id, 'revealed']
      return [q.id, i < index ? 'skipped' : null]
    })
  )
}
