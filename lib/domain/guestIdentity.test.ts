import { describe, it, expect } from 'vitest'
import {
  EMPTY_DEVICE_STATE,
  deviceStateKey,
  ensureVoterId,
  getInitials,
  migrateDeviceState,
  parseDeviceState,
  readDeviceState,
  resolveCachedGuest,
  updateDeviceState,
} from './guestIdentity'

const ids = { eventId: 'ev-1', eventCode: 'abc123' }
const legacyGuest = JSON.stringify({ guestId: 'g1', guestName: 'Jamie' })

function memoryStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  }
}

describe('parseDeviceState', () => {
  it('is empty for missing, corrupted or non-object values', () => {
    for (const raw of [null, '{nope', 'null', '5', '"x"', '[]']) {
      expect(parseDeviceState(raw)).toEqual(EMPTY_DEVICE_STATE)
    }
  })

  it('drops only the fields with the wrong type', () => {
    const raw = JSON.stringify({ guestId: 7, guestName: 'Jamie', voterId: '', tableId: 't1' })
    expect(parseDeviceState(raw)).toEqual({ guestId: null, guestName: 'Jamie', voterId: null, tableId: 't1' })
  })

  it('drops a guest ID that has no name', () => {
    expect(parseDeviceState(JSON.stringify({ guestId: 'g1' })).guestId).toBeNull()
  })
})

describe('resolveCachedGuest', () => {
  it('returns found for a valid cached guest', () => {
    expect(resolveCachedGuest(legacyGuest)).toEqual({
      state: 'found',
      guest: { guestId: 'g1', guestName: 'Jamie' },
    })
  })

  it('returns absent for missing, corrupted or wrongly shaped values', () => {
    for (const raw of [null, '{not valid json', '{}', JSON.stringify({ foo: 'bar' })]) {
      expect(resolveCachedGuest(raw)).toEqual({ state: 'absent' })
    }
  })
})

describe('legacy key migration', () => {
  const legacy = { 'guestId:ABC123': legacyGuest, 'guestName:ABC123': 'Jamie', 'tableId:ev-1': 't1' }
  const migrated = { guestId: 'g1', guestName: 'Jamie', voterId: null, tableId: 't1' }

  it('reads legacy values without writing', () => {
    const store = memoryStore(legacy)
    expect(readDeviceState(store, ids)).toEqual(migrated)
    expect(store.data.size).toBe(3)
  })

  it('moves them under the event ID once', () => {
    const store = memoryStore(legacy)
    migrateDeviceState(store, ids)
    expect([...store.data.keys()]).toEqual([deviceStateKey('ev-1')])
    expect(readDeviceState(store, ids)).toEqual(migrated)
  })

  it('keeps a freeform name', () => {
    const store = memoryStore({ 'guestName:ABC123': 'Sam' })
    expect(readDeviceState(store, ids)).toEqual({ ...EMPTY_DEVICE_STATE, guestName: 'Sam' })
  })

  it('falls back to the freeform name when the linked value is corrupted', () => {
    const store = memoryStore({ 'guestId:ABC123': '{bad', 'guestName:ABC123': 'Sam' })
    expect(readDeviceState(store, ids)).toEqual({ ...EMPTY_DEVICE_STATE, guestName: 'Sam' })
  })

  it('prefers the current record over leftover legacy values', () => {
    const store = memoryStore({
      ...legacy,
      [deviceStateKey('ev-1')]: JSON.stringify({ guestName: 'Sam', voterId: 'v1', tableId: 't2' }),
    })
    expect(readDeviceState(store, ids)).toEqual({ guestId: null, guestName: 'Sam', voterId: 'v1', tableId: 't2' })
  })

  it('does not resurrect a cleared value', () => {
    const store = memoryStore(legacy)
    updateDeviceState(store, ids, { guestId: null, guestName: null, tableId: null })
    expect(readDeviceState(store, ids)).toEqual(EMPTY_DEVICE_STATE)
  })

  it('writes nothing when there is nothing to migrate', () => {
    const store = memoryStore()
    migrateDeviceState(store, ids)
    expect(store.data.size).toBe(0)
  })
})

describe('updateDeviceState', () => {
  it('patches only the given fields and keeps events apart', () => {
    const store = memoryStore()
    updateDeviceState(store, ids, { voterId: 'v1' })
    updateDeviceState(store, ids, { tableId: 't1' })
    expect(readDeviceState(store, ids)).toEqual({ ...EMPTY_DEVICE_STATE, voterId: 'v1', tableId: 't1' })
    expect(readDeviceState(store, { eventId: 'ev-2', eventCode: 'zzz999' })).toEqual(EMPTY_DEVICE_STATE)
  })
})

describe('getInitials', () => {
  it('takes the first letter of the first two words', () => {
    expect(getInitials('Jamie Rivera')).toBe('JR')
  })

  it('takes one letter for a single-word name', () => {
    expect(getInitials('Jamie')).toBe('J')
  })

  it('ignores extra whitespace between words', () => {
    expect(getInitials('  Jamie   Rivera  ')).toBe('JR')
  })

  it('returns empty string for an empty name', () => {
    expect(getInitials('')).toBe('')
  })
})

describe('ensureVoterId', () => {
  it('creates an ID once per event, keeping the rest of the record', () => {
    const store = memoryStore({ 'guestName:ABC123': 'Sam' })
    const voterId = ensureVoterId(store, ids)
    expect(ensureVoterId(store, ids)).toBe(voterId)
    expect(readDeviceState(store, ids)).toEqual({ ...EMPTY_DEVICE_STATE, guestName: 'Sam', voterId })
    expect(ensureVoterId(store, { eventId: 'ev-2', eventCode: 'zzz999' })).not.toBe(voterId)
  })

  it('replaces a corrupted value', () => {
    const store = memoryStore({ [deviceStateKey('ev-1')]: JSON.stringify({ voterId: 'not-a-uuid' }) })
    expect(ensureVoterId(store, ids)).not.toBe('not-a-uuid')
  })
})
