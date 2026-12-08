import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  answersInputSchemaFor,
  missingRequired,
  parseAnswers,
  parseQuestions,
  questionnaireTemplateBodySchema,
  shortTextMax,
  validateAnswers,
  validateQuestionnairePatch,
  type Question,
} from './questionnaire'
import { InvalidInputError } from './runOfShowInput'

const base = { help: '', required: false }
const song = { title: 'Song', artist: 'Artist' }
const fullSong = { ...song, isrc: null, provider: null, providerTrackId: null, albumArtUrl: null }

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

describe('parseQuestions', () => {
  it('skips unknown types and keeps the rest', () => {
    const qs = parseQuestions([
      { id: 'a', type: 'date', label: 'When', ...base },
      { id: 'b', type: 'long_text', label: 'Story', ...base },
    ])
    expect(qs.map((q) => q.id)).toEqual(['b'])
    expect(console.error).toHaveBeenCalled()
  })
  it('drops duplicate ids after the first', () => {
    const qs = parseQuestions([
      { id: 'a', type: 'long_text', label: 'One', ...base },
      { id: 'a', type: 'short_text', label: 'Two', ...base },
    ])
    expect(qs).toHaveLength(1)
    expect(qs[0].label).toBe('One')
  })
  it('returns [] for non-arrays', () => {
    expect(parseQuestions(null)).toEqual([])
  })
  it('enforces id, momentKey and limits', () => {
    const qs = parseQuestions([
      { id: '', type: 'long_text', label: 'x', ...base },
      { id: 'x'.repeat(65), type: 'long_text', label: 'x', ...base },
      { id: 'm1', type: 'moment_song', label: 'x', ...base, momentKey: 'Bad Key', allowNote: false },
      { id: 'm2', type: 'moment_song', label: 'x', ...base, momentKey: 'first_dance', allowNote: true },
      { id: 'l', type: 'long_text', label: 'x'.repeat(201), ...base },
      { id: 'h', type: 'long_text', label: 'x', help: 'x'.repeat(501), required: false },
      { id: 'o', type: 'single_choice', label: 'x', ...base, options: Array(21).fill('a'), allowOther: false },
      { id: 'p', type: 'people', label: 'x', ...base, target: { kind: 'moment', momentKey: 'BAD' }, roleHint: '' },
    ])
    expect(qs.map((q) => q.id)).toEqual(['m2'])
  })
  it('caps at 100 questions', () => {
    const raw = Array.from({ length: 120 }, (_, i) => ({ id: `q${i}`, type: 'long_text', label: 'x', ...base }))
    expect(parseQuestions(raw)).toHaveLength(100)
  })
})

const questions: Question[] = [
  { id: 'sec', type: 'section', label: 'Hi', ...base },
  { id: 'intro', type: 'short_text', label: 'Intro', ...base, target: 'couple_introduction' },
  { id: 'story', type: 'long_text', label: 'Story', ...base },
  { id: 'one', type: 'single_choice', label: 'One', ...base, options: ['a', 'b'], allowOther: false },
  { id: 'many', type: 'multi_choice', label: 'Many', ...base, options: ['a', 'b'], allowOther: true },
  { id: 'must', type: 'song_list', label: 'Must', ...base, target: 'must_play', max: 2 },
  { id: 'fd', type: 'moment_song', label: 'FD', ...base, momentKey: 'first_dance', allowNote: true },
  { id: 'cp', type: 'people', label: 'Couple', ...base, target: { kind: 'couple' }, roleHint: '' },
  { id: 'mp', type: 'people', label: 'Party', ...base, target: { kind: 'moment', momentKey: 'intro' }, roleHint: '' },
]

describe('parseAnswers', () => {
  it('drops unknown ids, bad moment_song, keeps valid song_list', () => {
    const a = parseAnswers(questions, { ghost: 'x', fd: 'a string', must: [song], story: 'hello' })
    expect(Object.keys(a).sort()).toEqual(['must', 'story'])
    expect((a.must as unknown[])[0]).toMatchObject(song)
  })
  it('never throws on garbage', () => {
    expect(parseAnswers(questions, 'nope')).toEqual({})
    expect(parseAnswers(questions, null)).toEqual({})
  })
  it('enforces B2-R1 limits by dropping', () => {
    const a = parseAnswers(questions, {
      intro: 'x'.repeat(201),
      story: 'x'.repeat(4001),
      one: 'c',
      many: ['a', 'a', 'b'],
      must: [song, song, song],
      fd: { song, note: 'x'.repeat(201) },
    })
    expect(a).toEqual({})
  })
  it('handles choices and other', () => {
    expect(parseAnswers(questions, { one: 'b', many: ['a', 'custom'] })).toEqual({ one: 'b', many: ['a', 'custom'] })
    expect(parseAnswers(questions, { many: ['x'.repeat(201)] })).toEqual({})
  })
  it('normalizes people by target', () => {
    const a = parseAnswers(questions, {
      cp: [{ name: 'Ann', phonetic: 'AN', role: 'ignored' }],
      mp: [{ name: 'Bob' }],
    })
    expect(a.cp).toEqual([{ name: 'Ann', phonetic: 'AN', role: '', partner: '' }])
    expect(a.mp).toEqual([{ name: 'Bob', phonetic: '', role: '', partner: '' }])
    const five = Array.from({ length: 5 }, (_, i) => ({ name: `n${i}` }))
    expect(parseAnswers(questions, { cp: five })).toEqual({})
  })
  it('defaults moment_song note', () => {
    expect(parseAnswers(questions, { fd: { song: null } }).fd).toEqual({ song: null, note: '' })
  })
})

describe('validateAnswers hardening', () => {
  it('non-object input gives empty questionIds', () => {
    for (const raw of [null, 'x', [], 3]) expect(validateAnswers(questions, raw)).toEqual({ ok: false, questionIds: [] })
  })
  it('rejects aggregate over 64KB', () => {
    const big = { ...song, title: 'x'.repeat(200), artist: 'y'.repeat(200) }
    const qs: Question[] = Array.from({ length: 10 }, (_, i) => ({
      id: `s${i}`, type: 'song_list', label: 'x', ...base, target: 'none', max: null,
    }))
    const raw = Object.fromEntries(qs.map((q) => [q.id, Array(100).fill(big)]))
    expect(validateAnswers(qs, raw)).toEqual({ ok: false, questionIds: [], tooLarge: true })
    expect(answersInputSchemaFor(qs).safeParse(raw).success).toBe(false)
  })
  it('drops junk keys, section ids and __proto__ from output', () => {
    const raw = JSON.parse('{"__proto__":{"x":1},"sec":"hi","junk":"j","story":"ok"}')
    const r = validateAnswers(questions, raw)
    expect(r.ok && Object.keys(r.answers)).toEqual(['story'])
    expect(parseQuestions([{ id: '__proto__', type: 'long_text', label: 'x', ...base }])).toEqual([])
    expect(parseQuestions([{ id: 'a b', type: 'long_text', label: 'x', ...base }])).toEqual([])
  })
  it('single_choice with allowOther accepts other text up to 200', () => {
    const q: Question[] = [{ id: 'c', type: 'single_choice', label: 'x', ...base, options: ['a'], allowOther: true }]
    expect(parseAnswers(q, { c: 'mine' })).toEqual({ c: 'mine' })
    expect(parseAnswers(q, { c: 'x'.repeat(201) })).toEqual({})
  })
  it('multi_choice allows options+1 with other, rejects duplicates', () => {
    expect(parseAnswers(questions, { many: ['a', 'b', 'other'] })).toEqual({ many: ['a', 'b', 'other'] })
    expect(parseAnswers(questions, { many: ['a', 'a'] })).toEqual({})
  })
  it('moment_song note forced empty when allowNote false', () => {
    const q: Question[] = [{ id: 'm', type: 'moment_song', label: 'x', ...base, momentKey: 'k', allowNote: false }]
    expect(parseAnswers(q, { m: { song: null, note: 'hi' } })).toEqual({ m: { song: null, note: '' } })
  })
  it('song_list max below 100 is enforced', () => {
    expect(parseAnswers(questions, { must: [song, song] }).must).toHaveLength(2)
    expect(parseAnswers(questions, { must: [song, song, song] })).toEqual({})
  })
})

describe('validateAnswers', () => {
  it('reports invalid ids', () => {
    expect(validateAnswers(questions, { story: 'ok', one: 'zzz', fd: 3 })).toEqual({
      ok: false,
      questionIds: ['one', 'fd'],
    })
  })
  it('returns parsed answers when valid', () => {
    expect(validateAnswers(questions, { story: 'ok' })).toEqual({ ok: true, answers: { story: 'ok' } })
    expect(answersInputSchemaFor(questions).safeParse({ story: 'ok' }).success).toBe(true)
  })
})

describe('missingRequired', () => {
  const req = (q: Question) => ({ ...q, required: true }) as Question
  it('flags empty required short_text, ignores section', () => {
    const qs = [req(questions[0]), req(questions[1])]
    expect(missingRequired(qs, { intro: '   ' })).toEqual(['intro'])
    expect(missingRequired(qs, { intro: 'hi' })).toEqual([])
  })
  it('covers arrays, moment_song and people', () => {
    const qs = [req(questions[4]), req(questions[5]), req(questions[6]), req(questions[7])]
    expect(missingRequired(qs, { many: [], must: [], fd: { song: null, note: 'n' }, cp: [] })).toEqual([
      'many',
      'must',
      'fd',
      'cp',
    ])
    expect(
      missingRequired(qs, {
        many: ['a'],
        must: [fullSong],
        fd: { song: fullSong, note: '' },
        cp: [{ name: 'A', phonetic: '', role: '', partner: '' }],
      }),
    ).toEqual([])
  })
  it('ignores non-required', () => {
    expect(missingRequired(questions, {})).toEqual([])
  })
})

describe('questionnaireTemplateBodySchema', () => {
  it('accepts title/intro/questions', () => {
    expect(questionnaireTemplateBodySchema.safeParse({ title: 't', intro: '', questions: [] }).success).toBe(true)
    expect(questionnaireTemplateBodySchema.safeParse({ title: 't' }).success).toBe(false)
  })
})

describe('validateQuestionnairePatch', () => {
  const q = (id: string) => ({ id, type: 'long_text', label: 'Story', ...base })

  it('passes valid fields through, trimming the title', () => {
    const out = validateQuestionnairePatch({ title: '  Plan  ', intro: 'Hi', questions: [q('a')] as Question[] })
    expect(out).toEqual({ title: 'Plan', intro: 'Hi', questions: [q('a')] })
  })
  it('leaves absent fields absent', () => {
    expect(validateQuestionnairePatch({ intro: '' })).toEqual({ intro: '' })
  })
  it('rejects a blank or over-long title', () => {
    expect(() => validateQuestionnairePatch({ title: '   ' })).toThrow(InvalidInputError)
    expect(() => validateQuestionnairePatch({ title: 'x'.repeat(121) })).toThrow(InvalidInputError)
  })
  it('rejects an intro over 2000 characters', () => {
    expect(validateQuestionnairePatch({ intro: 'x'.repeat(2000) }).intro).toHaveLength(2000)
    expect(() => validateQuestionnairePatch({ intro: 'x'.repeat(2001) })).toThrow(InvalidInputError)
  })
  it('rejects questions that parsing would drop', () => {
    const bad = [q('a'), { id: 'b', type: 'date', label: 'When', ...base }] as unknown as Question[]
    expect(() => validateQuestionnairePatch({ questions: bad })).toThrow(InvalidInputError)
    const dup = [q('a'), q('a')] as Question[]
    expect(() => validateQuestionnairePatch({ questions: dup })).toThrow(InvalidInputError)
  })
  it('rejects more than 100 questions', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => q(`q${i}`)) as Question[]
    expect(validateQuestionnairePatch({ questions: many(100) }).questions).toHaveLength(100)
    expect(() => validateQuestionnairePatch({ questions: many(101) })).toThrow(InvalidInputError)
  })
})

describe('contact short_text targets', () => {
  const contact: Question[] = [
    { id: 'cn', type: 'short_text', label: 'Contact', ...base, target: 'contact_name' },
    { id: 'ph', type: 'short_text', label: 'Phone', ...base, target: 'contact_phone' },
  ]
  it('parses contact targets but not venue ones', () => {
    expect(parseQuestions(contact)).toHaveLength(2)
    for (const target of ['venue_name', 'venue_address']) {
      expect(parseQuestions([{ id: 'v', type: 'short_text', label: 'V', ...base, target }])).toEqual([])
    }
  })
  it('caps answers at the planning field limits', () => {
    expect(shortTextMax('contact_name')).toBe(120)
    expect(shortTextMax('contact_phone')).toBe(40)
    expect(validateAnswers(contact, { cn: 'x'.repeat(121) })).toEqual({ ok: false, questionIds: ['cn'] })
    expect(validateAnswers(contact, { ph: '5'.repeat(41) })).toEqual({ ok: false, questionIds: ['ph'] })
  })
  it('saves a partial phone number (format is checked at apply)', () => {
    expect(validateAnswers(contact, { ph: '555' })).toMatchObject({ ok: true })
  })
})
