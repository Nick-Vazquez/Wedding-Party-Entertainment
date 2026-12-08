import { z } from 'zod'

const person = z.object({
  name: z.string().trim().min(1).max(120),
  phonetic: z.string().max(120).catch(''),
})

// Invalid people are dropped; more than 4 are truncated.
const people = z
  .array(z.unknown())
  .transform((arr) =>
    arr
      .flatMap((p) => {
        const r = person.safeParse(p)
        return r.success ? [r.data] : []
      })
      .slice(0, 4),
  )
  .catch([])

export const NOTES_MAX = 4000
export const PHONE_MAX = 40
export const CONTACT_NAME_MAX = 120

// Lenient on formatting (spaces, dashes, dots, parens, leading +, x/ext extension) but needs at least 7 digits.
const PHONE_RE = /^\+?[\d\s().-]+(?:\s*(?:x|ext\.?)\s*\d{1,6})?$/i

export function isValidPhone(raw: string): boolean {
  const s = raw.trim()
  if (s === '') return true
  return s.length <= PHONE_MAX && PHONE_RE.test(s) && (s.replace(/(?:x|ext\.?)\s*\d+$/i, '').match(/\d/g)?.length ?? 0) >= 7
}

export const planningSchema = z.object({
  couple: z
    .object({
      people,
      introduction: z.string().max(200).catch(''),
    })
    .catch({ people: [], introduction: '' }),
  venueName: z.string().max(200).catch(''),
  venueAddress: z.string().max(500).catch(''),
  contactName: z.string().max(CONTACT_NAME_MAX).catch(''),
  contactPhone: z.string().max(PHONE_MAX).refine(isValidPhone).catch(''),
  notes: z.string().max(NOTES_MAX).catch(''),
  notesOnPrintouts: z.boolean().catch(false),
  // Minutes after midnight on the event's day; >= 1440 is past midnight.
  hardStop: z.number().int().min(0).max(2879).nullable().catch(null),
})

export type Planning = z.infer<typeof planningSchema>

// Pre-0058 rows (or rows written by an old deploy) carry one free-text venueAndContacts blob. It can't be split
// reliably, so it surfaces as notes and stays on printouts, matching how it printed before.
function upgradeLegacy(obj: Record<string, unknown>): Record<string, unknown> {
  const { venueAndContacts: legacy, ...rest } = obj
  if (typeof legacy !== 'string' || legacy.trim() === '' || 'notes' in rest) return rest
  return { ...rest, notes: legacy, notesOnPrintouts: true }
}

export function parsePlanning(raw: unknown): Planning {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  return planningSchema.parse(upgradeLegacy(obj))
}

// Notes print only when the DJ opted in and there is something to print.
export function notesForPrintout(planning: Pick<Planning, 'notes' | 'notesOnPrintouts'>): string | null {
  if (!planning.notesOnPrintouts) return null
  const notes = planning.notes.trim()
  return notes === '' ? null : notes
}
