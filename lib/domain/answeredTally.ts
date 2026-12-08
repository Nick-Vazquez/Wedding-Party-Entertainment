import { naturalCompare } from './naturalSort'
import type { TableAnswer } from './tableAnswers'

export type AnsweredTable = {
  label: string
  avatar: string
  correct: boolean | null
}
export type AnsweredTally = { total: number; answered: AnsweredTable[] }

// D4: the label when it's 3 characters or fewer, else initials of up to 3 words, else
// the first 3 characters. A leading "Table" word is dropped first ("Table 12" → "12")
// and a numeric word keeps all its digits ("Head 12" → "H12"), so numbered tables stay
// distinguishable.
export function avatarText(label: string): string {
  const trimmed = label.trim().replace(/^table\s+/i, '')
  if (trimmed.length <= 3) return trimmed
  const words = trimmed.split(/\s+/).filter(Boolean)
  if (words.length === 1) return words[0].slice(0, 3)
  return words
    .slice(0, 3)
    .map((w) => (/^\d+$/.test(w) ? w : w[0].toUpperCase()))
    .join('')
}

/** Accessible name for a table: a bare number reads as "Table 3". */
export function tableName(label: string): string {
  return /^\d+$/.test(label.trim()) ? `Table ${label.trim()}` : label
}

// The tally for both the DJ page and the display snapshot (so they can't drift): only
// tables that answered `questionId`, natural order. `correct` stays null unless the
// caller passes the answer key, which it must only do once the question is revealed.
export function answeredTally(
  tables: { id: string; label: string }[],
  answers: TableAnswer[],
  questionId: string | null,
  correctChoiceIndex: number | null
): AnsweredTally {
  const byTable = new Map(answers.filter((a) => a.questionId === questionId).map((a) => [a.tableId, a.choiceIndex]))
  const answered = tables
    .filter((t) => byTable.has(t.id))
    .sort((a, b) => naturalCompare(a.label, b.label))
    .map((t) => ({
      label: t.label,
      avatar: avatarText(t.label),
      correct: correctChoiceIndex === null ? null : byTable.get(t.id) === correctChoiceIndex,
    }))
  return { total: tables.length, answered }
}
