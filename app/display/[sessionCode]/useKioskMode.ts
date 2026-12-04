'use client'

import { useEffect, useState } from 'react'

const IDLE_MS = 3000

// Keeps the screen awake, and reports whether the pointer is idle and the page full screen.
export function useKioskMode() {
  const [idle, setIdle] = useState(true)
  const [fullscreen, setFullscreen] = useState(false)

  useEffect(() => {
    let lock: WakeLockSentinel | undefined
    let stopped = false
    // The browser drops the lock whenever the tab is hidden.
    async function acquire() {
      if (document.visibilityState !== 'visible') return
      try {
        const next = await navigator.wakeLock?.request('screen')
        if (stopped) await next?.release()
        else lock = next
      } catch {
        // Unsupported or refused (e.g. battery saver): the screen just isn't held.
      }
    }
    acquire()
    document.addEventListener('visibilitychange', acquire)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', acquire)
      lock?.release().catch(() => {})
    }
  }, [])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const wake = () => {
      setIdle(false)
      clearTimeout(timer)
      timer = setTimeout(() => setIdle(true), IDLE_MS)
    }
    const onFullscreen = () => setFullscreen(document.fullscreenElement !== null)
    window.addEventListener('pointermove', wake)
    window.addEventListener('pointerdown', wake)
    document.addEventListener('fullscreenchange', onFullscreen)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointermove', wake)
      window.removeEventListener('pointerdown', wake)
      document.removeEventListener('fullscreenchange', onFullscreen)
    }
  }, [])

  return { idle, fullscreen }
}
