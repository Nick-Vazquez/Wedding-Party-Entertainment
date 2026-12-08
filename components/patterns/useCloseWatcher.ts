'use client'

import { useEffect, useEffectEvent } from 'react'

// Not in TypeScript's DOM lib yet. https://html.spec.whatwg.org/multipage/interaction.html#closewatcher
interface CloseWatcherLike extends EventTarget {
  destroy(): void
  onclose: ((event: Event) => void) | null
}
type CloseWatcherConstructor = new () => CloseWatcherLike

// S7: closes a surface on the Android back gesture (and Escape) without touching
// history. Feature-detected; a no-op where CloseWatcher doesn't exist. An Escape
// keydown that something else handles should call preventDefault(), which stops
// the browser turning it into a close request.
export function useCloseWatcher(enabled: boolean, onClose: () => void): void {
  const handleClose = useEffectEvent(onClose)

  useEffect(() => {
    if (!enabled || !('CloseWatcher' in window)) return
    const Ctor = (window as unknown as { CloseWatcher: CloseWatcherConstructor }).CloseWatcher
    const watcher = new Ctor()
    watcher.onclose = () => handleClose()
    return () => watcher.destroy()
  }, [enabled])
}

