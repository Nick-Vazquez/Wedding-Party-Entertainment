import { z } from 'zod'
import { DJ_SOFTWARE_KEYS, EVENT_TYPE_KEYS, EVENTS_PER_YEAR_KEYS } from './options'

const dedupe = <T extends string>(xs: T[]) => [...new Set(xs)]

export const waitlistSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  name: z.string().trim().min(1).max(120),
  eventsPerYear: z.enum(EVENTS_PER_YEAR_KEYS).optional(),
  eventTypes: z.array(z.enum(EVENT_TYPE_KEYS)).default([]).transform(dedupe),
  djSoftware: z.array(z.enum(DJ_SOFTWARE_KEYS)).default([]).transform(dedupe),
})

export type WaitlistInput = z.infer<typeof waitlistSchema>

export type ParseResult =
  | { ok: true; data: WaitlistInput }
  | { ok: false; fieldErrors: Record<string, string[]> }

export function parseWaitlistForm(formData: FormData): ParseResult {
  const eventsPerYear = formData.get('eventsPerYear')
  const parsed = waitlistSchema.safeParse({
    email: formData.get('email') ?? '',
    name: formData.get('name') ?? '',
    eventsPerYear: eventsPerYear === '' || eventsPerYear === null ? undefined : eventsPerYear,
    eventTypes: formData.getAll('eventTypes'),
    djSoftware: formData.getAll('djSoftware'),
  })
  if (parsed.success) return { ok: true, data: parsed.data }
  return { ok: false, fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]> }
}
