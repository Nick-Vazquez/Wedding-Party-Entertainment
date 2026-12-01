type QuestionRef = { id: string; order: number }

export function nextQuestionId(questions: QuestionRef[], currentQuestionId: string | null): string | null {
  const sorted = [...questions].sort((a, b) => a.order - b.order)
  if (currentQuestionId === null) return sorted[0]?.id ?? null

  const currentIndex = sorted.findIndex((q) => q.id === currentQuestionId)
  return sorted[currentIndex + 1]?.id ?? null
}

export function advanceSession(
  questions: QuestionRef[],
  currentQuestionId: string | null,
  currentStatus?: 'pending' | 'running' | 'revealed' | 'finished'
): { status: 'running' | 'finished'; currentQuestionId: string | null } {
  // I1: once a session has finished, advancing again must stay finished — without
  // this guard, `currentQuestionId === null` is indistinguishable from "nothing has
  // started yet", so a stray click after the round ends jumps everyone back to Q1.
  if (currentStatus === 'finished') return { status: 'finished', currentQuestionId: null }

  const next = nextQuestionId(questions, currentQuestionId)
  return next === null ? { status: 'finished', currentQuestionId: null } : { status: 'running', currentQuestionId: next }
}
