import { z } from 'zod'
import { MAX_PEOPLE, VENDORS, type RunOfShowItem } from './runOfShow'
import { songRefSchema } from './songRef'
import { CONTACT_NAME_MAX, NOTES_MAX, PHONE_MAX, isValidPhone, planningSchema, parsePlanning, type Planning } from './planning'

// Strict counterpart of personSchema (whose .catch blanks bad stored values): over-limit input is rejected.
export const personInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  phonetic: z.string().max(120).default(''),
  role: z.string().max(80).default(''),
  partner: z.string().max(120).default(''),
})

// Blank text is stored as null.
const text = (max: number) =>
  z
    .string()
    .max(max)
    .nullable()
    .transform((s) => (s === null || s.trim() === '' ? null : s))

// Unknown vendors are filtered out, not rejected.
const vendors = z.array(z.string()).transform((vs) => VENDORS.filter((v) => vs.includes(v)))

const fields = {
  title: z.string().trim().min(1).max(120),
  plannedMinutes: z.number().int().min(0).max(2879).nullable(),
  durationMinutes: z.number().int().min(0).nullable(),
  pinned: z.boolean(),
  song: songRefSchema.nullable(),
  songNote: text(200),
  people: z.array(personInputSchema).max(MAX_PEOPLE),
  script: text(4000),
  cue: text(200),
  vendors,
  vendorNotes: text(2000),
  djNotes: text(2000),
}

// Only sent fields are written; unknown keys (including momentKey and id) are rejected.
export const itemPatchSchema = z.object(fields).partial().strict()

export const itemCreateSchema = z
  .object({
    ...fields,
    momentKey: z.string().regex(/^[a-z0-9_]{1,60}$/).nullable(),
    // Insert after the item at this position; -1 inserts first, omitted appends.
    afterPosition: z.number().int().min(-1).max(10000),
  })
  .partial()
  .required({ title: true })
  .strict()

// Thrown by the data layer when input fails the strict schemas (routes check first and return 400).
export class InvalidInputError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidInputError'
  }
}

export type ItemPatch = z.infer<typeof itemPatchSchema>

const COLUMN: Record<string, string> = {
  title: 'title',
  momentKey: 'moment_key',
  plannedMinutes: 'planned_minutes',
  durationMinutes: 'duration_minutes',
  pinned: 'pinned',
  song: 'song',
  songNote: 'song_note',
  people: 'people',
  script: 'script',
  cue: 'cue',
  vendors: 'vendors',
  vendorNotes: 'vendor_notes',
  djNotes: 'dj_notes',
}

// camelCase item fields -> snake_case row, skipping undefined and non-column keys.
export function toRow(item: Partial<Omit<RunOfShowItem, 'id' | 'updatedAt'>>): Record<string, unknown> {
  const row: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(item)) {
    if (v !== undefined && COLUMN[k]) row[COLUMN[k]] = v
  }
  return row
}

export const shiftBodySchema = z.object({
  itemId: z.string().uuid(),
  deltaMinutes: z.number().int().min(-1440).max(1440),
})

export const applyTemplateBodySchema = z.object({
  template: z.union([z.literal('standard'), z.string().uuid()]),
  replace: z.boolean().optional(),
})

export const saveTemplateBodySchema = z.object({ name: z.string().trim().min(1).max(80) })

export const reorderBodySchema = z.object({ ids: z.array(z.string().uuid()) })

export const couplePersonInputSchema = z
  .object({ name: z.string().trim().min(1).max(120), phonetic: z.string().max(120) })
  .strict()

export const planningPatchSchema = z
  .object({
    couple: z
      .object({
        people: z.array(couplePersonInputSchema).max(4),
        introduction: z.string().max(200),
      })
      .strict(),
    venueName: z.string().trim().max(200),
    venueAddress: z.string().trim().max(500),
    contactName: z.string().trim().max(CONTACT_NAME_MAX),
    contactPhone: z.string().trim().max(PHONE_MAX).refine(isValidPhone),
    notes: z.string().max(NOTES_MAX),
    notesOnPrintouts: z.boolean(),
    hardStop: z.number().int().min(0).max(2879).nullable(),
  })
  .partial()
  .strict()

export function parsePlanningPatch(raw: unknown): { ok: true; patch: Partial<Planning> } | { ok: false } {
  const r = planningPatchSchema.safeParse(raw)
  return r.success ? { ok: true, patch: r.data } : { ok: false }
}

// Top-level fields in the patch replace the current value (couple is replaced whole).
export function mergePlanning(current: Planning, patch: Partial<Planning>): Planning {
  return planningSchema.parse({ ...parsePlanning(current), ...patch })
}
