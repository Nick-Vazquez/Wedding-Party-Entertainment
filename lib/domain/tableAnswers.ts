export type Vote = {
  voterId: string
  tableId: string
  questionId: string
  choiceIndex: number
  updatedAt: string // timestamptz as PostgREST renders it
}

export type TableAnswer = { tableId: string; questionId: string; choiceIndex: number }

type Tally = { choiceIndex: number; count: number; latest: string }

// Most votes wins. On a tie, the choice that reached that count first, i.e. whose
// latest vote is oldest. Timestamps are compared as strings because Date drops the
// microseconds; PostgREST's single UTC format sorts correctly that way.
function beats(a: Tally, b: Tally) {
  if (a.count !== b.count) return a.count > b.count
  if (a.latest !== b.latest) return a.latest < b.latest
  return a.choiceIndex < b.choiceIndex
}

export function computeTableAnswers(votes: Vote[]): TableAnswer[] {
  const groups = new Map<string, { tableId: string; questionId: string; tallies: Map<number, Tally> }>()
  for (const { tableId, questionId, choiceIndex, updatedAt } of votes) {
    const key = `${tableId}:${questionId}`
    const group = groups.get(key) ?? { tableId, questionId, tallies: new Map<number, Tally>() }
    groups.set(key, group)
    const tally = group.tallies.get(choiceIndex)
    group.tallies.set(choiceIndex, {
      choiceIndex,
      count: (tally?.count ?? 0) + 1,
      latest: tally && tally.latest > updatedAt ? tally.latest : updatedAt,
    })
  }

  return Array.from(groups.values(), ({ tableId, questionId, tallies }) => ({
    tableId,
    questionId,
    choiceIndex: Array.from(tallies.values()).reduce((best, t) => (beats(t, best) ? t : best)).choiceIndex,
  }))
}

// One table's votes per choice, plus the answer they add up to.
export function tableSplit(votes: Vote[], tableId: string, questionId: string, choiceCount: number) {
  const own = votes.filter((v) => v.tableId === tableId && v.questionId === questionId)
  const counts = Array.from({ length: choiceCount }, (_, i) => own.filter((v) => v.choiceIndex === i).length)
  return { counts, answer: computeTableAnswers(own)[0]?.choiceIndex ?? null }
}
