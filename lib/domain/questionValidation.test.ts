import { describe, it, expect } from 'vitest'
import { validateQuestionDraft } from './questionValidation'

describe('validateQuestionDraft', () => {
  it('rejects empty text', () => {
    expect(validateQuestionDraft({ text: '', choices: ['A', 'B'], correctChoiceIndex: 0 })).toBe('Question text is required.')
  })

  it('rejects whitespace-only text', () => {
    expect(validateQuestionDraft({ text: '   ', choices: ['A', 'B'], correctChoiceIndex: 0 })).toBe('Question text is required.')
  })

  it('rejects fewer than 2 choices', () => {
    expect(validateQuestionDraft({ text: 'Q', choices: ['A'], correctChoiceIndex: 0 })).toBe('At least 2 choices are required.')
  })

  it('rejects an empty choice', () => {
    expect(validateQuestionDraft({ text: 'Q', choices: ['A', ''], correctChoiceIndex: 0 })).toBe('Choices cannot be empty.')
  })

  it('rejects no correct choice selected', () => {
    expect(validateQuestionDraft({ text: 'Q', choices: ['A', 'B'], correctChoiceIndex: null })).toBe('Select which choice is correct.')
  })

  it('rejects a correct choice index that is out of range (e.g. after deleting that choice)', () => {
    expect(validateQuestionDraft({ text: 'Q', choices: ['A', 'B'], correctChoiceIndex: 5 })).toBe('Select which choice is correct.')
  })

  it('accepts a valid draft', () => {
    expect(validateQuestionDraft({ text: 'Q', choices: ['A', 'B'], correctChoiceIndex: 1 })).toBeNull()
  })
})
