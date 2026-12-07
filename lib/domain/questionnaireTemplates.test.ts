import { describe, expect, it, vi } from 'vitest'
import { parseTemplates } from './planningTemplates'
import { parseQuestions, questionnaireTemplateBodySchema } from './questionnaire'
import { instantiateQuestions, STANDARD_WEDDING_QUESTIONNAIRE as T } from './questionnaireTemplates'

describe('STANDARD_WEDDING_QUESTIONNAIRE', () => {
  const parsed = parseQuestions(T.body.questions)

  it('is a built-in questionnaire template that passes the body schema', () => {
    expect(T).toMatchObject({ id: null, kind: 'questionnaire', name: 'Standard wedding', builtIn: true })
    expect(questionnaireTemplateBodySchema.safeParse(T.body).success).toBe(true)
    expect(T.body.title).toBe('Plan your music')
  })

  it('parses without dropping anything', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(parseQuestions(T.body.questions)).toHaveLength(T.body.questions.length)
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })

  it('has the expected sections and moment keys', () => {
    expect(parsed.filter((q) => q.type === 'section').map((q) => q.label)).toEqual([
      'About you',
      'Grand entrance',
      'Key moments',
      'Music',
    ])
    expect(parsed.flatMap((q) => (q.type === 'moment_song' ? [q.momentKey] : []))).toEqual([
      'grand_entrance',
      'first_dance',
      'parent_dance_1',
      'parent_dance_2',
      'cake_cutting',
      'last_dance',
    ])
  })

  it('has people questions for the couple, grand entrance and toasts', () => {
    const targets = parsed.flatMap((q) => (q.type === 'people' ? [JSON.stringify(q.target)] : []))
    expect(targets).toEqual([
      '{"kind":"couple"}',
      '{"kind":"moment","momentKey":"grand_entrance"}',
      '{"kind":"moment","momentKey":"toasts"}',
    ])
  })

  it('has unique ids', () => {
    expect(new Set(parsed.map((q) => q.id)).size).toBe(parsed.length)
  })
})

describe('instantiateQuestions', () => {
  it('copies questions with new unique ids', () => {
    const a = instantiateQuestions(T.body.questions)
    const b = instantiateQuestions(T.body.questions)
    expect(a).toHaveLength(T.body.questions.length)
    expect(a.map((q) => q.label)).toEqual(b.map((q) => q.label))
    expect(new Set([...a, ...b].map((q) => q.id)).size).toBe(a.length * 2)
  })

  it('round-trips through parseTemplates', () => {
    const rows = [{ id: 'x', kind: 'questionnaire', name: 'Mine', body: T.body }]
    expect(parseTemplates(rows, 'questionnaire', questionnaireTemplateBodySchema)).toHaveLength(1)
  })
})
