import { describe, it, expect } from 'vitest'
import { answeredTally, avatarText, tableName } from './answeredTally'

const tables = [
  { id: 't10', label: '10' },
  { id: 't2', label: '2' },
  { id: 'th', label: 'Head table' },
  { id: 't1', label: '1' },
]
const answers = [
  { tableId: 't10', questionId: 'q1', choiceIndex: 1 },
  { tableId: 't2', questionId: 'q1', choiceIndex: 0 },
  { tableId: 'th', questionId: 'q1', choiceIndex: 1 },
  { tableId: 't1', questionId: 'q2', choiceIndex: 1 }, // another question
]

describe('answeredTally', () => {
  it('lists only tables that answered this question, naturally sorted, with the total', () => {
    const tally = answeredTally(tables, answers, 'q1', null)
    expect(tally.total).toBe(4)
    expect(tally.answered.map((t) => t.label)).toEqual(['2', '10', 'Head table'])
  })

  it('keeps correct null before the reveal', () => {
    expect(answeredTally(tables, answers, 'q1', null).answered.every((t) => t.correct === null)).toBe(true)
  })

  it('marks correct and incorrect once given the answer key', () => {
    expect(answeredTally(tables, answers, 'q1', 1).answered.map((t) => [t.label, t.correct])).toEqual([
      ['2', false],
      ['10', true],
      ['Head table', true],
    ])
  })

  it('is empty with no current question', () => {
    expect(answeredTally(tables, answers, null, null)).toEqual({
      total: 4,
      answered: [],
    })
  })
})

describe('avatarText', () => {
  it.each([
    ['1', '1'],
    ['12', '12'],
    ['VIP', 'VIP'],
    ['Head table', 'HT'],
    ['Table 12', '12'],
    ['table vip', 'vip'],
    ['Head 12', 'H12'],
    ['Bride and groom party', 'BAG'],
    ['Family', 'Fam'],
  ])('%s → %s', (label, avatar) => {
    expect(avatarText(label)).toBe(avatar)
  })
})

describe('tableName', () => {
  it('prefixes a bare number', () => {
    expect(tableName('3')).toBe('Table 3')
    expect(tableName('Table 3')).toBe('Table 3')
    expect(tableName('Head table')).toBe('Head table')
  })
})
