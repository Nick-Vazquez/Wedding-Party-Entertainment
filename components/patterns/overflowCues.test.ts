import { describe, it, expect } from 'vitest'
import { fadeMask, overflowCues, revealDelta } from './overflowCues'

describe('overflowCues', () => {
  it('shows no cues when the content fits', () => {
    expect(overflowCues(0, 400, 400)).toEqual({ start: false, end: false })
    expect(overflowCues(0, 400, 200)).toEqual({ start: false, end: false })
  })

  it('shows only the end cue at the top of overflowing content', () => {
    expect(overflowCues(0, 400, 1000)).toEqual({ start: false, end: true })
  })

  it('shows both cues in the middle', () => {
    expect(overflowCues(300, 400, 1000)).toEqual({ start: true, end: true })
  })

  it('shows only the start cue at the end', () => {
    expect(overflowCues(600, 400, 1000)).toEqual({ start: true, end: false })
  })

  it('treats sub-pixel remainders as the end', () => {
    expect(overflowCues(599.5, 400, 1000)).toEqual({ start: true, end: false })
    expect(overflowCues(0.5, 400, 1000)).toEqual({ start: false, end: true })
  })

  it('uses the magnitude of negative RTL scroll positions', () => {
    expect(overflowCues(-600, 400, 1000)).toEqual({ start: true, end: false })
  })
})

describe('fadeMask', () => {
  it('is absent when nothing overflows', () => {
    expect(fadeMask('x', { start: false, end: false })).toBeUndefined()
  })

  it('fades only the edges with more content, along the axis', () => {
    expect(fadeMask('x', { start: true, end: false })?.maskImage).toBe(
      'linear-gradient(to right, transparent, black 1.5rem, black, black)'
    )
    expect(fadeMask('y', { start: false, end: true })?.maskImage).toBe(
      'linear-gradient(to bottom, black, black, black calc(100% - 1.5rem), transparent)'
    )
  })
})

describe('revealDelta', () => {
  it('leaves a visible item alone', () => {
    expect(revealDelta(50, 100, 300, 24)).toBe(0)
  })

  it('scrolls back to reveal an item past the start, clearing the fade', () => {
    expect(revealDelta(-40, 10, 300, 24)).toBe(-64)
  })

  it('scrolls forward to reveal an item past the end, clearing the fade', () => {
    expect(revealDelta(280, 340, 300, 24)).toBe(64)
  })

  it('keeps the start visible when the item is wider than the strip', () => {
    expect(revealDelta(100, 600, 300, 24)).toBe(76)
  })
})
