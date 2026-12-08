import { describe, it, expect } from 'vitest'
import {
  goTo,
  previousTargetId,
  primaryAction,
  primaryLabel,
  primaryStep,
  questionListStatuses,
  skipTargetId,
  type SessionState,
  type StepQuestion,
} from './session'

// Deliberately out of order: everything must sort by `order`.
const questions: StepQuestion[] = [
  { id: 'q3', order: 2, revealed: false },
  { id: 'q1', order: 0, revealed: false },
  { id: 'q2', order: 1, revealed: false },
]
const withRevealed = (...ids: string[]) => questions.map((q) => ({ ...q, revealed: ids.includes(q.id) }))
const at = (status: SessionState['status'], currentQuestionId: string | null): SessionState => ({
  status,
  currentQuestionId,
})

describe('primaryStep', () => {
  it('starts on the first question, running', () => {
    expect(primaryStep(questions, at('pending', null))).toEqual({
      status: 'running',
      currentQuestionId: 'q1',
      reveal: false,
    })
  })

  it('reveals the running question in place and persists the reveal', () => {
    expect(primaryStep(questions, at('running', 'q1'))).toEqual({
      status: 'revealed',
      currentQuestionId: 'q1',
      reveal: true,
    })
  })

  it('goes from revealed to the next question, running', () => {
    expect(primaryStep(withRevealed('q1'), at('revealed', 'q1'))).toEqual({
      status: 'running',
      currentQuestionId: 'q2',
      reveal: false,
    })
  })

  it('lands revealed when the next question was already revealed', () => {
    expect(primaryStep(withRevealed('q1', 'q2'), at('revealed', 'q1'))).toEqual({
      status: 'revealed',
      currentQuestionId: 'q2',
      reveal: false,
    })
  })

  it('finishes from the last revealed question', () => {
    expect(primaryStep(withRevealed('q3'), at('revealed', 'q3'))).toEqual({
      status: 'finished',
      currentQuestionId: null,
      reveal: false,
    })
  })

  it('walks start, reveal, next … finish', () => {
    let qs = questions
    let state: SessionState = at('pending', null)
    const seen: string[] = []
    for (let i = 0; i < 7; i++) {
      const next = primaryStep(qs, state)
      if (!next) break
      seen.push(`${next.status}:${next.currentQuestionId}`)
      if (next.reveal) qs = qs.map((q) => (q.id === next.currentQuestionId ? { ...q, revealed: true } : q))
      state = next
    }
    expect(seen).toEqual([
      'running:q1',
      'revealed:q1',
      'running:q2',
      'revealed:q2',
      'running:q3',
      'revealed:q3',
      'finished:null',
    ])
  })

  it('keeps finished sticky (I1)', () => {
    expect(primaryStep(questions, at('finished', null))).toBeNull()
    expect(primaryAction(questions, at('finished', null))).toBe('none')
  })

  it('does nothing with no questions', () => {
    expect(primaryStep([], at('pending', null))).toBeNull()
  })
})

describe('primaryAction and primaryLabel', () => {
  it.each([
    [at('pending', null), 'start', 'Start trivia'],
    [at('running', 'q2'), 'reveal', 'Reveal answer'],
    [at('revealed', 'q2'), 'next', 'Next question'],
    [at('revealed', 'q3'), 'finish', 'Finish trivia'],
    [at('finished', null), 'none', 'Trivia finished'],
  ] as const)('%o → %s', (state, action, label) => {
    expect(primaryAction(questions, state)).toBe(action)
    expect(primaryLabel(action)).toBe(label)
  })

  it('shows the present participle while pending', () => {
    expect(primaryLabel('reveal', true)).toBe('Revealing…')
  })

  it('says there are no questions rather than finished', () => {
    expect(primaryLabel(primaryAction([], at('pending', null)), false, false)).toBe('No questions yet')
  })
})

describe('goTo', () => {
  it('lands running on an unrevealed question', () => {
    expect(goTo(questions, 'q2')).toEqual({
      status: 'running',
      currentQuestionId: 'q2',
      reveal: false,
    })
  })

  it('lands revealed (view-only) on a revealed question', () => {
    expect(goTo(withRevealed('q2'), 'q2')).toEqual({
      status: 'revealed',
      currentQuestionId: 'q2',
      reveal: false,
    })
  })

  it('rejects a question outside the list', () => {
    expect(goTo(questions, 'other-event-question')).toBeNull()
  })
})

describe('previousTargetId', () => {
  it('is the previous question in order', () => {
    expect(previousTargetId(questions, at('revealed', 'q2'))).toBe('q1')
  })

  it('is null on the first question and before starting', () => {
    expect(previousTargetId(questions, at('running', 'q1'))).toBeNull()
    expect(previousTargetId(questions, at('pending', null))).toBeNull()
  })

  it('is the last question from finished', () => {
    expect(previousTargetId(questions, at('finished', null))).toBe('q3')
  })

  it('back onto a revealed question lands revealed', () => {
    const qs = withRevealed('q1')
    expect(goTo(qs, previousTargetId(qs, at('running', 'q2'))!)).toEqual({
      status: 'revealed',
      currentQuestionId: 'q1',
      reveal: false,
    })
  })
})

describe('skipTargetId', () => {
  it('is the next question, and going there leaves the current one unrevealed', () => {
    const target = skipTargetId(questions, at('running', 'q1'))
    expect(target).toBe('q2')
    expect(goTo(questions, target!)).toEqual({
      status: 'running',
      currentQuestionId: 'q2',
      reveal: false,
    })
  })

  it('is null on the last question, before starting and once finished', () => {
    expect(skipTargetId(questions, at('running', 'q3'))).toBeNull()
    expect(skipTargetId(questions, at('pending', null))).toBeNull()
    expect(skipTargetId(questions, at('finished', null))).toBeNull()
  })
})

describe('questionListStatuses', () => {
  it('marks current, revealed, and unrevealed questions before the current one as skipped', () => {
    const statuses = questionListStatuses(withRevealed('q1'), at('running', 'q3'))
    expect(Object.fromEntries(statuses)).toEqual({
      q1: 'revealed',
      q2: 'skipped',
      q3: 'current',
    })
  })

  it('leaves questions not reached yet blank', () => {
    expect(Object.fromEntries(questionListStatuses(questions, at('running', 'q1')))).toEqual({
      q1: 'current',
      q2: null,
      q3: null,
    })
  })

  it('counts every unrevealed question as skipped once finished', () => {
    expect(Object.fromEntries(questionListStatuses(withRevealed('q2'), at('finished', null)))).toEqual({
      q1: 'skipped',
      q2: 'revealed',
      q3: 'skipped',
    })
  })
})
