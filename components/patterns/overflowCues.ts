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
