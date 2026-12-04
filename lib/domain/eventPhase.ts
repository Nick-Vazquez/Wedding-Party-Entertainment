export const PHASE_OVERRIDES = ['auto', 'pre-event', 'live'] as const
export type PhaseOverride = (typeof PHASE_OVERRIDES)[number]
export type EventPhase = 'pre-event' | 'live' | 'ended'

export const LIVE_LEAD_MS = 2 * 60 * 60 * 1000
export const ENDS_AFTER_MS = 12 * 60 * 60 * 1000 // also in event_has_ended() (0047)

export type PhaseInput = {
  startsAt: string | null
  override: PhaseOverride
  now: number
  endedAt: string | null // set by "End event"
  reopened: boolean // turns the safety net off
}

export type PhaseState = {
  phase: EventPhase
  changesAt: number | null // when the clock alone will next change the phase
}

export function resolvePhase({ startsAt, override, now, endedAt, reopened }: PhaseInput): PhaseState {
  if (endedAt) return { phase: 'ended', changesAt: null }
  // Safety net, so a recap appears even if nobody presses "End event".
  const endsAt = startsAt && !reopened ? Date.parse(startsAt) + ENDS_AFTER_MS : null
  if (endsAt !== null && now >= endsAt) return { phase: 'ended', changesAt: null }

  if (override !== 'auto') return { phase: override, changesAt: endsAt }
  const liveAt = startsAt ? Date.parse(startsAt) - LIVE_LEAD_MS : null
  if (liveAt !== null && now < liveAt) return { phase: 'pre-event', changesAt: liveAt }
  return { phase: 'live', changesAt: endsAt }
}
