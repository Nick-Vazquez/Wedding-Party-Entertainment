export type OverflowCues = { start: boolean; end: boolean }

// Sub-pixel scroll positions (zoom, fractional DPR) never quite reach the end.
const EPSILON = 1

// Which edges of a scroll region have more content past them (S13).
// `scrollPos` may be negative for horizontal RTL scrolling, so its magnitude is used.
export function overflowCues(scrollPos: number, clientSize: number, scrollSize: number): OverflowCues {
  const pos = Math.abs(scrollPos)
  return {
    start: pos > EPSILON,
    end: pos + clientSize < scrollSize - EPSILON,
  }
}

const FADE = '1.5rem'

// The S13 edge cue as a mask instead of a coloured overlay, so it works on any background.
export function fadeMask(axis: 'x' | 'y', { start, end }: OverflowCues): { maskImage: string; WebkitMaskImage: string } | undefined {
  if (!start && !end) return undefined
  const head = start ? `transparent, black ${FADE}` : 'black, black'
  const tail = end ? `black calc(100% - ${FADE}), transparent` : 'black, black'
  const mask = `linear-gradient(to ${axis === 'x' ? 'right' : 'bottom'}, ${head}, ${tail})`
  return { maskImage: mask, WebkitMaskImage: mask }
}

// How far to scroll a strip so an item is fully visible, with `pad` px of room so it
// clears the edge fade. Positions are relative to the strip's visible box; 0 when it fits.
export function revealDelta(itemStart: number, itemEnd: number, viewSize: number, pad = 0): number {
  if (itemStart < pad) return itemStart - pad
  if (itemEnd > viewSize - pad) return Math.min(itemEnd - viewSize + pad, itemStart - pad)
  return 0
}
