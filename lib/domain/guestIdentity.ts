import { isUuid, randomUuid } from './uuid'

// All guest state a device keeps for an event, shared by every guest-facing page.
export type DeviceState = {
  guestId: string | null // set only when linked to a guest record
  guestName: string | null // linked or freeform
  voterId: string | null
  tableId: string | null // manual table pick only; an assigned seat is never stored
}

// eventCode is only needed to find the pre-consolidation keys, so it must be the event's original join code.
export type DeviceKeyIds = { eventId: string; eventCode: string }

export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export type CachedGuest = { guestId: string; guestName: string }
export type ResolvedCachedGuest = { state: 'absent' } | { state: 'found'; guest: CachedGuest }

export const EMPTY_DEVICE_STATE: DeviceState = { guestId: null, guestName: null, voterId: null, tableId: null }

export function deviceStateKey(eventId: string) {
  return `guest:${eventId}`
}

// Join codes are upper-cased, as they are stored.
function legacyKeys({ eventId, eventCode }: DeviceKeyIds) {
  const code = eventCode.toUpperCase()
  return { guest: `guestId:${code}`, name: `guestName:${code}`, table: `tableId:${eventId}` }
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('')
}

function parseObject(raw: string | null): Record<string, unknown> {
  if (raw === null) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

// Corrupted or hand-edited storage must degrade to "unknown", never blank a
// guest's page. Fields are validated one by one so one bad value costs only itself.
export function parseDeviceState(raw: string | null): DeviceState {
  const parsed = parseObject(raw)
  const guestName = text(parsed.guestName)
  return {
    guestId: guestName ? text(parsed.guestId) : null,
    guestName,
    voterId: text(parsed.voterId),
    tableId: text(parsed.tableId),
  }
}

// Parse of the legacy `guestId:<CODE>` value.
export function resolveCachedGuest(raw: string | null): ResolvedCachedGuest {
  const { guestId, guestName } = parseObject(raw)
  return typeof guestId === 'string' && typeof guestName === 'string'
    ? { state: 'found', guest: { guestId, guestName } }
    : { state: 'absent' }
}

// Pure: the current record with any not-yet-migrated legacy values folded in.
// Values already in the current record win.
export function readDeviceState(store: KeyValueStore, ids: DeviceKeyIds): DeviceState {
  const keys = legacyKeys(ids)
  const current = parseDeviceState(store.getItem(deviceStateKey(ids.eventId)))
  const cached = resolveCachedGuest(store.getItem(keys.guest))
  const linked = cached.state === 'found' ? cached.guest : null

  const identity = current.guestName
    ? { guestId: current.guestId, guestName: current.guestName }
    : linked
      ? { guestId: text(linked.guestId), guestName: text(linked.guestName) }
      : { guestId: null, guestName: text(store.getItem(keys.name)) }

  return {
    ...identity,
    voterId: current.voterId,
    tableId: current.tableId ?? text(store.getItem(keys.table)),
  }
}

// The only write path. Always retires the legacy keys, so a cleared value can't
// be resurrected from them. Writes before removing: a failed write loses nothing.
export function updateDeviceState(store: KeyValueStore, ids: DeviceKeyIds, patch: Partial<DeviceState>): DeviceState {
  const next = { ...readDeviceState(store, ids), ...patch }
  store.setItem(deviceStateKey(ids.eventId), JSON.stringify(next))
  Object.values(legacyKeys(ids)).forEach((key) => store.removeItem(key))
  return next
}

export function migrateDeviceState(store: KeyValueStore, ids: DeviceKeyIds): void {
  if (Object.values(legacyKeys(ids)).some((key) => store.getItem(key) !== null)) {
    updateDeviceState(store, ids, {})
  }
}

// "Person" means device: one random ID per event, used to count votes. Created on
// first use; a corrupted value is replaced.
export function ensureVoterId(store: KeyValueStore, ids: DeviceKeyIds): string {
  const { voterId } = readDeviceState(store, ids)
  if (isUuid(voterId)) return voterId
  const next = randomUuid()
  updateDeviceState(store, ids, { voterId: next })
  return next
}
