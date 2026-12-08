import { z } from 'zod'
import { songRefSchema, type SongRef } from './songRef'
import type { AnnouncedPerson } from './runOfShow'
import { couplePersonInputSchema, InvalidInputError, personInputSchema } from './runOfShowInput'
import { CONTACT_NAME_MAX, PHONE_MAX } from './planning'

// Limits mirror B2-R1 so the couple-side save and apply never disagree with the data layer.
const MAX_QUESTIONS = 100
const MAX_COUPLE_PEOPLE = 4
const MAX_MOMENT_PEOPLE = 30
const MAX_SONGS = 100
const MAX_OPTIONS = 20
const MAX_ANSWERS_BYTES = 65536

const momentKey = z.string().regex(/^[a-z0-9_]{1,60}$/)

const common = {
  id: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,64}$/)
    .refine((id) => id !== '__proto__' && id !== 'constructor' && id !== 'prototype'),
  label: z.string().trim().min(1).max(200),
  help: z.string().max(500).default(''),
  required: z.boolean().default(false),
}
const options = z.array(z.string().trim().min(1).max(100)).max(MAX_OPTIONS)

// Venue fields are deliberately not targets: the DJ owns those.
export const SHORT_TEXT_TARGETS = ['none', 'couple_introduction', 'contact_name', 'contact_phone'] as const
export type ShortTextTarget = (typeof SHORT_TEXT_TARGETS)[number]

// Answer length cap per target, matching the planning field it lands in. Phone format is checked at apply time,
// not here: answers autosave while the couple types, so a partial number must still save.
export function shortTextMax(target: ShortTextTarget): number {
  switch (target) {
    case 'couple_introduction':
      return 200
    case 'contact_name':
      return CONTACT_NAME_MAX
    case 'contact_phone':
      return PHONE_MAX
    case 'none':
      return 500
  }
}

const questionSchema = z.discriminatedUnion('type', [
  z.object({ ...common, type: z.literal('section') }),
  z.object({
    ...common,
    type: z.literal('short_text'),
    target: z.enum(SHORT_TEXT_TARGETS).default('none'),
  }),
  z.object({ ...common, type: z.literal('long_text') }),
  z.object({ ...common, type: z.literal('single_choice'), options, allowOther: z.boolean().default(false) }),
  z.object({ ...common, type: z.literal('multi_choice'), options, allowOther: z.boolean().default(false) }),
  z.object({
    ...common,
    type: z.literal('song_list'),
    target: z.enum(['must_play', 'do_not_play', 'none']).default('none'),
    max: z.number().int().min(1).max(MAX_SONGS).nullable().default(null),
  }),
  z.object({ ...common, type: z.literal('moment_song'), momentKey, allowNote: z.boolean().default(false) }),
  z.object({
    ...common,
    type: z.literal('people'),
    target: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('couple') }),
      z.object({ kind: z.literal('moment'), momentKey }),
    ]),
    roleHint: z.string().max(100).default(''),
  }),
])

export type Question = z.infer<typeof questionSchema>

export function parseQuestions(raw: unknown): Question[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: Question[] = []
  for (const entry of raw) {
    const r = questionSchema.safeParse(entry)
    if (!r.success) {
      console.error('questionnaire: skipping invalid question', r.error.issues[0]?.message)
      continue
    }
    if (seen.has(r.data.id)) {
      console.error('questionnaire: dropping duplicate question id', r.data.id)
      continue
    }
    seen.add(r.data.id)
    out.push(r.data)
    if (out.length >= MAX_QUESTIONS) break
  }
  return out
}

export type QuestionnairePatch = { title?: string; intro?: string; questions?: Question[] }

// Data-layer guard for DJ writes: unlike parseQuestions, nothing is silently dropped.
export function validateQuestionnairePatch(patch: QuestionnairePatch): QuestionnairePatch {
  const out: QuestionnairePatch = {}
  if (patch.title !== undefined) {
    const title = typeof patch.title === 'string' ? patch.title.trim() : ''
    if (title.length < 1 || title.length > 120) throw new InvalidInputError('Invalid questionnaire title')
    out.title = title
  }
  if (patch.intro !== undefined) {
    if (typeof patch.intro !== 'string' || patch.intro.length > 2000) {
      throw new InvalidInputError('Invalid questionnaire intro')
    }
    out.intro = patch.intro
  }
  if (patch.questions !== undefined) {
    const raw: unknown = patch.questions
    if (!Array.isArray(raw) || raw.length > MAX_QUESTIONS) throw new InvalidInputError('Invalid questions')
    const questions = parseQuestions(raw)
    if (questions.length !== raw.length) throw new InvalidInputError('Invalid questions')
    out.questions = questions
  }
  return out
}

export type Answer =
  | string
  | string[]
  | SongRef[]
  | { song: SongRef | null; note: string }
  | AnnouncedPerson[]
export type Answers = Record<string, Answer>

const choiceValue = (q: { options: string[]; allowOther: boolean }) =>
  q.allowOther
    ? z.string().trim().min(1).max(200)
    : z.string().refine((v) => q.options.includes(v))

const coupleAnswerPerson = personInputSchema
  .pick({ name: true, phonetic: true })
  .pipe(couplePersonInputSchema)
  .transform((p): AnnouncedPerson => ({ ...p, role: '', partner: '' }))

// Strict per-question answer schema; undefined for questions that take no answer.
function answerSchemaFor(q: Question): z.ZodType<Answer> | undefined {
  switch (q.type) {
    case 'section':
      return undefined
    case 'short_text':
      return z.string().max(shortTextMax(q.target))
    case 'long_text':
      return z.string().max(4000)
    case 'single_choice':
      return choiceValue(q)
    case 'multi_choice':
      return z
        .array(choiceValue(q))
        .max(q.options.length + (q.allowOther ? 1 : 0))
        .refine((a) => new Set(a).size === a.length)
    case 'song_list':
      return z.array(songRefSchema).max(Math.min(q.max ?? MAX_SONGS, MAX_SONGS))
    case 'moment_song':
      return z
        .object({ song: songRefSchema.nullable(), note: z.string().max(200).default('') })
        .transform((a) => (q.allowNote ? a : { ...a, note: '' }))
    case 'people':
      return q.target.kind === 'couple'
        ? z.array(coupleAnswerPerson).max(MAX_COUPLE_PEOPLE)
        : z.array(personInputSchema).max(MAX_MOMENT_PEOPLE)
  }
}

export type AnswersValidation =
  | { ok: true; answers: Answers }
  | { ok: false; questionIds: string[]; tooLarge?: true }

// Strict: any invalid answer is reported. Ids that match no answerable question are ignored.
// Rejects (tooLarge) when the parsed answers exceed 64 KB of UTF-8 JSON.
// Persist the parsed output only, never the request body.
export function validateAnswers(questions: Question[], raw: unknown): AnswersValidation {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ok: false, questionIds: [] }
  const input = raw as Record<string, unknown>
  const answers: Answers = Object.create(null)
  const bad: string[] = []
  for (const q of questions) {
    if (!Object.hasOwn(input, q.id)) continue
    const schema = answerSchemaFor(q)
    if (!schema) continue
    const r = schema.safeParse(input[q.id])
    if (r.success) answers[q.id] = r.data
    else bad.push(q.id)
  }
  if (bad.length) return { ok: false, questionIds: bad }
  if (new TextEncoder().encode(JSON.stringify(answers)).length > MAX_ANSWERS_BYTES) {
    return { ok: false, questionIds: [], tooLarge: true }
  }
  return { ok: true, answers }
}

// Persist the parsed output only, never the request body.
export function answersInputSchemaFor(questions: Question[]) {
  return z.unknown().transform((raw, ctx) => {
    const r = validateAnswers(questions, raw)
    if (r.ok) return r.answers
    ctx.addIssue({ code: 'custom', message: r.tooLarge ? 'answers too large' : `invalid answers: ${r.questionIds.join(',')}` })
    return z.NEVER
  })
}

// Never throws: answers that are unknown or violate their question's limits are dropped.
export function parseAnswers(questions: Question[], raw: unknown): Answers {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {}
  const input = raw as Record<string, unknown>
  const answers: Answers = Object.create(null)
  for (const q of questions) {
    if (!Object.hasOwn(input, q.id)) continue
    const r = answerSchemaFor(q)?.safeParse(input[q.id])
    if (r?.success) answers[q.id] = r.data
  }
  return answers
}

export function missingRequired(questions: Question[], answers: Answers): string[] {
  return questions.flatMap((q) => {
    if (!q.required || q.type === 'section') return []
    const a = answers[q.id]
    let missing: boolean
    if (a === undefined) missing = true
    else if (typeof a === 'string') missing = a.trim() === ''
    else if (Array.isArray(a)) missing = a.length === 0 || (q.type === 'people' && !(a as AnnouncedPerson[]).some((p) => p.name.trim() !== ''))
    else missing = q.type === 'moment_song' && a.song === null
    return missing ? [q.id] : []
  })
}

export const questionnaireTemplateBodySchema = z.object({
  title: z.string(),
  intro: z.string(),
  questions: z.array(z.unknown()),
})
