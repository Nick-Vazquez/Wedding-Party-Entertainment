import { describe, it, expect } from 'vitest'
import { nextQuestionId, advanceSession } from './session'

const questions = [
  { id: 'q1', order: 0 },
  { id: 'q2', order: 1 },
  { id: 'q3', order: 2 },
]

describe('nextQuestionId', () => {
  it('returns the first question when there is no current question', () => {
    expect(nextQuestionId(questions, null)).toBe('q1')
  })

  it('returns the next question in order', () => {
    expect(nextQuestionId(questions, 'q1')).toBe('q2')
  })

  it('returns null after the last question', () => {
    expect(nextQuestionId(questions, 'q3')).toBeNull()
  })
})

describe('advanceSession', () => {
  it('starts running at the first question when nothing is current', () => {
    expect(advanceSession(questions, null)).toEqual({ status: 'running', currentQuestionId: 'q1' })
  })

  it('moves to finished when advancing past the last question', () => {
    expect(advanceSession(questions, 'q3')).toEqual({ status: 'finished', currentQuestionId: null })
  })

  it('stays running for a middle question', () => {
    expect(advanceSession(questions, 'q1')).toEqual({ status: 'running', currentQuestionId: 'q2' })
  })

  it('stays finished when already finished, even though currentQuestionId is null', () => {
    expect(advanceSession(questions, null, 'finished')).toEqual({ status: 'finished', currentQuestionId: null })
  })
})
