import { naturalCompare } from './naturalSort'

type Table = { id: string; label: string }
type Question = { id: string; correctChoiceIndex: number }
type Answer = { tableId: string; questionId: string; choiceIndex: number }

export function computeLeaderboard(tables: Table[], questions: Question[], answers: Answer[]) {
  const correctByQuestion = new Map(questions.map((q) => [q.id, q.correctChoiceIndex]))

  const scores = tables.map((table) => {
    const correctCount = answers.filter(
      (a) => a.tableId === table.id && a.choiceIndex === correctByQuestion.get(a.questionId)
    ).length
    return { tableId: table.id, label: table.label, correctCount }
  })

  const sorted = [...scores].sort((a, b) => b.correctCount - a.correctCount || naturalCompare(a.label, b.label))

  let rank = 0
  let previousScore: number | null = null
  return sorted.map((entry, index) => {
    if (entry.correctCount !== previousScore) {
      rank = index + 1
      previousScore = entry.correctCount
    }
    return { ...entry, rank }
  })
}

// The one scoring rule for the DJ view and the big screen: only revealed questions count.
export function computeRevealedLeaderboard(
  tables: Table[],
  questions: (Question & { revealed: boolean })[],
  answers: Answer[]
) {
  return computeLeaderboard(tables, questions.filter((q) => q.revealed), answers)
}
