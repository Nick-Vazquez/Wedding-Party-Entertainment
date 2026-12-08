'use client'

import { useEffect, useState, type RefObject } from 'react'
import { overflowCues, type OverflowCues } from './overflowCues'

export { overflowCues, type OverflowCues }

// Tracks which edges of a scroll container have hidden content (S13). Re-measures on
// scroll, on resize of the container or its children, and when children change.
export function useOverflowCues(ref: RefObject<HTMLElement | null>, axis: 'x' | 'y'): OverflowCues {
  const [cues, setCues] = useState<OverflowCues>({ start: false, end: false })

  useEffect(() => {
    const el = ref.current
    if (!el) return

    function update() {
      if (!el) return
      const next =
        axis === 'y'
          ? overflowCues(el.scrollTop, el.clientHeight, el.scrollHeight)
          : overflowCues(el.scrollLeft, el.clientWidth, el.scrollWidth)
      setCues((prev) => (prev.start === next.start && prev.end === next.end ? prev : next))
    }

    // ResizeObserver reports once on observe(), which takes the initial measurement.
    const resize = new ResizeObserver(update)
    const observeAll = () => {
      resize.disconnect()
      resize.observe(el)
      for (const child of el.children) resize.observe(child)
    }
    observeAll()

    // A list growing past its height cap doesn't resize the capped container itself.
    const mutation = new MutationObserver(() => {
      observeAll()
      update()
    })
    mutation.observe(el, { childList: true })

    el.addEventListener('scroll', update, { passive: true })
    return () => {
      el.removeEventListener('scroll', update)
      mutation.disconnect()
      resize.disconnect()
    }
  }, [ref, axis])

  return cues
}
