import { describe, it, expect } from 'vitest'
import { songSearchQuery } from './songSearchQuery'

describe('songSearchQuery', () => {
  it('searches the title alone without an artist', () => {
    expect(songSearchQuery(' Septembre ', '')).toBe('Septembre')
    expect(songSearchQuery('Septembre', '   ')).toBe('Septembre')
  })

  it('appends the artist when one is typed', () => {
    expect(songSearchQuery('Septembre', ' Earth Wind ')).toBe('Septembre Earth Wind')
  })

  it('does not search on an artist alone', () => {
    expect(songSearchQuery('  ', 'Adele')).toBe('')
  })
})
