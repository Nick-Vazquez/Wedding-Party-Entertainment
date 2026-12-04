export const PHASE_OVERRIDES = ['auto', 'pre-event', 'live'] as const
export type PhaseOverride = (typeof PHASE_OVERRIDES)[number]
export type EventPhase = 'pre-event' | 'live'

export const LIVE_LEAD_MS = 2 * 60 * 60 * 1000

export type PhaseInput = {
  startsAt: string | null
  override: PhaseOverride
  now: number
}

export type PhaseState = {
  phase: EventPhase
  changesAt: number | null // when the clock alone will next change the phase
}

export function resolvePhase({ startsAt, override, now }: PhaseInput): PhaseState {
  if (override !== 'auto') return { phase: override, changesAt: null }
  if (!startsAt) return { phase: 'live', changesAt: null }
  const liveAt = Date.parse(startsAt) - LIVE_LEAD_MS
  return now < liveAt ? { phase: 'pre-event', changesAt: liveAt } : { phase: 'live', changesAt: null }
}
