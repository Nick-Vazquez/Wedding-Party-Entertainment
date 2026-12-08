import { isUuid } from './uuid'
import type { Branding } from './branding'
import type { EventPhase } from './eventPhase'

export const MAX_REQUESTER_NAME_LENGTH = 40

// What a client sends: a linked guest, or a name they typed.
export type RequesterInput = { guestId: string } | { name: string }
// What gets copied onto a request.
export type Requester = { guestId: string | null; name: string }

export function normalizeRequesterName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  // By code point, so truncation can't split an emoji.
  const name = Array.from(raw.trim()).slice(0, MAX_REQUESTER_NAME_LENGTH).join('').trim()
  return name || null
}

// Anything unusable means anonymous: a name must never block a request.
export function parseRequesterInput(raw: unknown): RequesterInput | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { guestId, name } = raw as Record<string, unknown>
  if (guestId !== undefined) return isUuid(guestId) ? { guestId } : null
  const normalized = normalizeRequesterName(name)
  return normalized ? { name: normalized } : null
}

// A re-request of a pending track names it only if nobody has yet.
export function claimsRequest(existingName: string | null, requester: Requester | null): boolean {
  return existingName === null && requester !== null
}

// D6 + D-31: one choice over the two stored booleans. `showRequesterNames` covers the
// live phase and the recap, `preEventRequesterNames` the guest pages before the event.
export const REQUESTER_NAMES_MODES = ['never', 'during', 'always'] as const
export type RequesterNamesMode = (typeof REQUESTER_NAMES_MODES)[number]
type NameFlags = Pick<Branding, 'showRequesterNames' | 'preEventRequesterNames'>

// The old separate toggles allowed "before the event only". It reads as `never`, the
// private choice, so the guest pages honour what the merged control shows.
export function requesterNamesMode(branding: NameFlags): RequesterNamesMode {
  if (!branding.showRequesterNames) return 'never'
  return branding.preEventRequesterNames ? 'always' : 'during'
}

export function requesterNamesPatch(mode: RequesterNamesMode): NameFlags {
  return { showRequesterNames: mode !== 'never', preEventRequesterNames: mode === 'always' }
}

export function parseRequesterNamesMode(raw: unknown): RequesterNamesMode | null {
  return REQUESTER_NAMES_MODES.find((m) => m === raw) ?? null
}

// Guest-facing pages only; the DJ always sees names.
export function showsRequesterNames(branding: Branding, phase: EventPhase): boolean {
  const mode = requesterNamesMode(branding)
  return phase === 'pre-event' ? mode === 'always' : mode !== 'never'
}
