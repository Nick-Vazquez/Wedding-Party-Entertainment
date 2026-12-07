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

export const planningSchema = z.object({
  couple: z
    .object({
      people,
      introduction: z.string().max(200).catch(''),
    })
    .catch({ people: [], introduction: '' }),
  venueAndContacts: z.string().max(2000).catch(''),
  // Minutes after midnight on the event's day; >= 1440 is past midnight.
  hardStop: z.number().int().min(0).max(2879).nullable().catch(null),
})

export type Planning = z.infer<typeof planningSchema>

export function parsePlanning(raw: unknown): Planning {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  return planningSchema.parse(obj)
}
