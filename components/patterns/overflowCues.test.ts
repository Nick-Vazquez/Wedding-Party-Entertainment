import { describe, it, expect } from 'vitest'
import { overflowCues } from './overflowCues'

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
