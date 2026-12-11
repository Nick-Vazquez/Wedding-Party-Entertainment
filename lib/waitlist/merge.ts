import type { WaitlistInput } from './schema'

export type ExistingSignup = {
  events_per_year: string | null
  event_types: string[]
  dj_software: string[]
} | null

// Only provided optional fields overwrite; name always updates.
// approved_at / created_at are deliberately never written here.
export function buildUpsertRow(
  input: WaitlistInput,
  existing: ExistingSignup,
  admit: { captcha: 'v2' | 'v3'; score: number | null },
  now: Date,
): Record<string, unknown> {
  return {
    email: input.email,
    name: input.name,
    events_per_year: input.eventsPerYear ?? existing?.events_per_year ?? null,
    event_types: input.eventTypes.length ? input.eventTypes : (existing?.event_types ?? []),
    dj_software: input.djSoftware.length ? input.djSoftware : (existing?.dj_software ?? []),
    captcha: admit.captcha,
    captcha_score: admit.score,
    updated_at: now.toISOString(),
  }
}
