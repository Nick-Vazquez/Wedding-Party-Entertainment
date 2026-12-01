type QuestionRef = { id: string; order: number }

export function nextQuestionId(questions: QuestionRef[], currentQuestionId: string | null): string | null {
  const sorted = [...questions].sort((a, b) => a.order - b.order)
  if (currentQuestionId === null) return sorted[0]?.id ?? null

  const currentIndex = sorted.findIndex((q) => q.id === currentQuestionId)
  return sorted[currentIndex + 1]?.id ?? null
}

export function advanceSession(
  questions: QuestionRef[],
  currentQuestionId: string | null
): { status: 'running' | 'finished'; currentQuestionId: string | null } {
  const next = nextQuestionId(questions, currentQuestionId)
  return next === null ? { status: 'finished', currentQuestionId: null } : { status: 'running', currentQuestionId: next }
}
