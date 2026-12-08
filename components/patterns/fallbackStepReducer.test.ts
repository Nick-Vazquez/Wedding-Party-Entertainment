import { describe, it, expect } from 'vitest'
import {
  canCommit,
  canOpen,
  fallbackStepReducer as reduce,
  initialFallbackState,
  missingFields,
  toggleVisible,
  type FallbackState,
} from './fallbackStepReducer'

type Song = { artist: string }
const initial = initialFallbackState<Song>({ artist: '' })
const typed = (primary: string, artist = '', mode: FallbackState<Song>['mode'] = 'search'): FallbackState<Song> => ({
  mode,
  primary,
  fallback: { artist },
})

describe('fallbackStepReducer', () => {
  it('starts in search with everything blank', () => {
    expect(initial).toEqual({ mode: 'search', primary: '', fallback: { artist: '' } })
  })

  it('hides the forward control while the primary is blank or whitespace', () => {
    expect(toggleVisible(initial)).toBe(false)
    expect(toggleVisible(typed('   '))).toBe(false)
    expect(toggleVisible(typed('Septembre'))).toBe(true)
  })

  it('ignores open while the primary is blank', () => {
    expect(reduce(initial, { type: 'open' })).toBe(initial)
    expect(reduce(typed('  '), { type: 'open' }).mode).toBe('search')
  })

  it('opens manual once the primary has text', () => {
    const s = reduce(typed('Septembre'), { type: 'open' })
    expect(s.mode).toBe('manual')
    expect(canOpen(s)).toBe(false)
  })

  it('keeps the back control visible in manual even if the primary is emptied', () => {
    const s = reduce(typed('Septembre', '', 'manual'), { type: 'primary', value: '' })
    expect(s.mode).toBe('manual')
    expect(toggleVisible(s)).toBe(true)
  })

  it('back keeps the primary and clears the fallback fields', () => {
    expect(reduce(typed('Septembre', 'Earth, Wind & Fire', 'manual'), { type: 'back' })).toEqual(typed('Septembre'))
  })

  it('reset (commit) returns to the initial state from manual', () => {
    expect(reduce(typed('Septembre', 'EWF', 'manual'), { type: 'reset' })).toEqual(initial)
  })

  it('reset after picking a result in manual returns to search and clears both fields', () => {
    const picked = reduce(typed('Septembre', 'Earth', 'manual'), { type: 'reset' })
    expect(picked.mode).toBe('search')
    expect(picked.primary).toBe('')
    expect(picked.fallback.artist).toBe('')
  })

  it('patches fallback fields', () => {
    expect(reduce(typed('a', '', 'manual'), { type: 'fallback', patch: { artist: 'b' } }).fallback).toEqual({
      artist: 'b',
    })
  })
})

describe('canCommit', () => {
  it('is false in search mode', () => {
    expect(canCommit(typed('Septembre', 'EWF'))).toBe(false)
  })

  it('needs the primary and every required fallback field (D-1: artist required)', () => {
    expect(canCommit(typed('Septembre', '', 'manual'))).toBe(false)
    expect(canCommit(typed('Septembre', '  ', 'manual'))).toBe(false)
    expect(canCommit(typed('', 'EWF', 'manual'))).toBe(false)
    expect(canCommit(typed('Septembre', 'EWF', 'manual'))).toBe(true)
  })

  it('treats fields outside `required` as optional', () => {
    const s: FallbackState<{ artist: string; note: string }> = {
      mode: 'manual',
      primary: 'x',
      fallback: { artist: 'y', note: '' },
    }
    expect(canCommit(s)).toBe(false)
    expect(missingFields(s)).toEqual(['note'])
    expect(canCommit(s, ['artist'])).toBe(true)
  })
})
