'use client'

import { useEffect, useState, type RefObject } from 'react'
import { keyboardInset } from './keyboardInset'

// S5: lifts a bottom sheet above the iOS keyboard. Returns the bottom inset in px
// to apply as an offset, and keeps the focused field inside `containerRef` in view.
export function useKeyboardInset(enabled: boolean, containerRef?: RefObject<HTMLElement | null>): number {
  const [inset, setInset] = useState(0)

  useEffect(() => {
    const vv = window.visualViewport
    if (!enabled || !vv) return
    const viewport = vv

    function revealFocused() {
      const container = containerRef?.current
      const focused = document.activeElement
      if (container && focused instanceof HTMLElement && container.contains(focused)) {
        focused.scrollIntoView({ block: 'nearest' })
      }
    }

    function update() {
      const next = keyboardInset(window.innerHeight, viewport.height, viewport.offsetTop)
      setInset(next)
      if (next > 0) requestAnimationFrame(revealFocused)
    }

    const frame = requestAnimationFrame(update)
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    const container = containerRef?.current
    container?.addEventListener('focusin', update)
    return () => {
      cancelAnimationFrame(frame)
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
      container?.removeEventListener('focusin', update)
    }
  }, [enabled, containerRef])

  return enabled ? inset : 0
}
