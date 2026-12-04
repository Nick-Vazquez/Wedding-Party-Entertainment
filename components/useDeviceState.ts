'use client'

import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import {
  migrateDeviceState,
  readDeviceState,
  updateDeviceState,
  type DeviceState,
} from '@/lib/domain/guestIdentity'

// The native `storage` event only fires in other tabs; this covers this one.
const CHANGE_EVENT = 'device-state-change'

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange)
  window.addEventListener(CHANGE_EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(CHANGE_EVENT, onChange)
  }
}

// state is null on the server and during hydration, so callers can hold back UI
// that depends on what the device remembers.
export function useDeviceState(eventId: string, eventCode: string) {
  // A string snapshot is referentially stable between unchanged reads.
  const snapshot = useSyncExternalStore(
    subscribe,
    () => JSON.stringify(readDeviceState(window.localStorage, { eventId, eventCode })),
    () => null
  )
  const state = useMemo(() => (snapshot === null ? null : (JSON.parse(snapshot) as DeviceState)), [snapshot])

  useEffect(() => {
    migrateDeviceState(window.localStorage, { eventId, eventCode })
  }, [eventId, eventCode])

  const update = useCallback(
    (patch: Partial<DeviceState>) => {
      updateDeviceState(window.localStorage, { eventId, eventCode }, patch)
      window.dispatchEvent(new Event(CHANGE_EVENT))
    },
    [eventId, eventCode]
  )

  return { state, update }
}
