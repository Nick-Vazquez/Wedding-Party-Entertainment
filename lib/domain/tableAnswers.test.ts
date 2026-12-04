import { describe, it, expect } from 'vitest'
import { computeTableAnswers, tableSplit, type Vote } from './tableAnswers'
import { computeLeaderboard } from './leaderboard'

let voter = 0
function vote(choiceIndex: number, second: string, extra: Partial<Vote> = {}): Vote {
  return {
    voterId: `v${voter++}`,
    tableId: 't1',
    questionId: 'q1',
    choiceIndex,
    updatedAt: `2026-12-03T10:00:${second}+00:00`,
    ...extra,
  }
}
const answer = (choiceIndex: number, tableId = 't1', questionId = 'q1') => ({ tableId, questionId, choiceIndex })

describe('computeTableAnswers', () => {
  it('picks the choice with the most votes', () => {
    expect(computeTableAnswers([vote(0, '01'), vote(1, '02'), vote(1, '03')])).toEqual([answer(1)])
  })

  it('breaks a tie with the choice that reached that count first', () => {
    // choice 1 had two votes at :03, choice 0 only at :04
    const votes = [vote(0, '01'), vote(1, '02'), vote(1, '03'), vote(0, '04')]
    expect(computeTableAnswers(votes)).toEqual([answer(1)])
  })

  it('compares Postgres timestamps below millisecond precision', () => {
    expect(computeTableAnswers([vote(0, '01.123457'), vote(1, '01.123456')])).toEqual([answer(1)])
    expect(computeTableAnswers([vote(0, '01.1'), vote(1, '01')])).toEqual([answer(1)])
  })

  it('follows a changed vote', () => {
    const first = vote(0, '01')
    const others = [vote(0, '02'), vote(1, '03')]
    expect(computeTableAnswers([first, ...others])).toEqual([answer(0)])
    expect(computeTableAnswers([{ ...first, choiceIndex: 1, updatedAt: '2026-12-03T10:00:04+00:00' }, ...others])).toEqual([
      answer(1),
    ])
  })

  it('keeps tables and questions apart, and moves a vote with its table', () => {
    const mover = vote(1, '01')
    const rest = [vote(0, '02', { tableId: 't2' }), vote(2, '03', { questionId: 'q2' })]
    expect(computeTableAnswers([mover, ...rest])).toEqual([answer(1), answer(0, 't2'), answer(2, 't1', 'q2')])
    expect(computeTableAnswers([{ ...mover, tableId: 't2', updatedAt: '2026-12-03T10:00:04+00:00' }, ...rest])).toEqual([
      answer(0, 't2'),
      answer(2, 't1', 'q2'),
    ])
  })

  it('scores a table once however many phones voted', () => {
    const answers = computeTableAnswers([vote(0, '01'), vote(0, '02'), vote(1, '03'), vote(1, '04', { tableId: 't2' })])
    const board = computeLeaderboard(
      [{ id: 't1', label: 'Table 1' }, { id: 't2', label: 'Table 2' }],
      [{ id: 'q1', correctChoiceIndex: 0 }],
      answers
    )
    expect(board.map((row) => [row.tableId, row.correctCount])).toEqual([['t1', 1], ['t2', 0]])
  })
})

describe('tableSplit', () => {
  it('counts votes per choice for one table and question', () => {
    const votes = [vote(0, '01'), vote(0, '02'), vote(2, '03'), vote(1, '04', { tableId: 't2' })]
    expect(tableSplit(votes, 't1', 'q1', 3)).toEqual({ counts: [2, 0, 1], answer: 0 })
  })

  it('has no answer without votes', () => {
    expect(tableSplit([], 't1', 'q1', 2)).toEqual({ counts: [0, 0], answer: null })
  })
})
