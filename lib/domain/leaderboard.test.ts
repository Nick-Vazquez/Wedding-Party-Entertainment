import { describe, it, expect } from 'vitest'
import { computeLeaderboard, computeRevealedLeaderboard } from './leaderboard'

const tables = [{ id: 't1', label: 'Table 1' }, { id: 't2', label: 'Table 2' }, { id: 't3', label: 'Table 3' }]
const questions = [
  { id: 'q1', correctChoiceIndex: 0 },
  { id: 'q2', correctChoiceIndex: 1 },
]

describe('computeLeaderboard', () => {
  it('ranks tables by correct answer count, descending', () => {
    const answers = [
      { tableId: 't1', questionId: 'q1', choiceIndex: 0 },
      { tableId: 't1', questionId: 'q2', choiceIndex: 1 },
      { tableId: 't2', questionId: 'q1', choiceIndex: 0 },
    ]
    const result = computeLeaderboard(tables, questions, answers)
    expect(result[0]).toEqual({ tableId: 't1', label: 'Table 1', correctCount: 2, rank: 1 })
    expect(result[1]).toEqual({ tableId: 't2', label: 'Table 2', correctCount: 1, rank: 2 })
  })

  it('gives tied tables the same rank, ordered by label as a stable tiebreak', () => {
    const answers = [
      { tableId: 't2', questionId: 'q1', choiceIndex: 0 },
      { tableId: 't1', questionId: 'q1', choiceIndex: 0 },
    ]
    const result = computeLeaderboard(tables, questions, answers)
    expect(result[0]).toEqual({ tableId: 't1', label: 'Table 1', correctCount: 1, rank: 1 })
    expect(result[1]).toEqual({ tableId: 't2', label: 'Table 2', correctCount: 1, rank: 1 })
    expect(result[2]).toEqual({ tableId: 't3', label: 'Table 3', correctCount: 0, rank: 3 })
  })

  it('breaks ties in natural label order, so "2" comes before "10"', () => {
    const result = computeLeaderboard(
      [{ id: 'a', label: '10' }, { id: 'b', label: '2' }],
      questions,
      []
    )
    expect(result.map((r) => r.label)).toEqual(['2', '10'])
  })

  it('returns every table at rank 1 with zero correct when there are no answers yet', () => {
    const result = computeLeaderboard(tables, questions, [])
    expect(result.every((r) => r.correctCount === 0 && r.rank === 1)).toBe(true)
    expect(result).toHaveLength(3)
  })
})

describe('computeRevealedLeaderboard', () => {
  it('ignores answers to questions that were never revealed', () => {
    const rows = computeRevealedLeaderboard(
      [{ id: 't1', label: 'Table 1' }],
      [
        { id: 'q1', correctChoiceIndex: 0, revealed: true },
        { id: 'q2', correctChoiceIndex: 0, revealed: false },
      ],
      [
        { tableId: 't1', questionId: 'q1', choiceIndex: 0 },
        { tableId: 't1', questionId: 'q2', choiceIndex: 0 },
      ]
    )
    expect(rows[0].correctCount).toBe(1)
  })
})
