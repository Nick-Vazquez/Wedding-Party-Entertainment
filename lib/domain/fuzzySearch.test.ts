import { describe, it, expect } from 'vitest'
import { buildSearchParams } from './fuzzySearch'

describe('buildSearchParams', () => {
  it('returns null for a blank query', () => {
    expect(buildSearchParams('evt1', '   ')).toBeNull()
  })

  it('returns null for a single-character query', () => {
    expect(buildSearchParams('evt1', 'j')).toBeNull()
  })

  it('trims and applies default threshold/limit', () => {
    expect(buildSearchParams('evt1', '  Jon ')).toEqual({
      eventId: 'evt1', query: 'Jon', threshold: 0.3, limit: 5,
    })
  })
})
