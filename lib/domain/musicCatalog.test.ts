import { describe, it, expect } from 'vitest'
import { isTrack } from './musicCatalog'

const track = {
  provider: 'spotify',
  providerTrackId: 't1',
  title: 'Thunderstruck',
  artist: 'AC/DC',
  albumArtUrl: null,
  isrc: null,
}

describe('isTrack', () => {
  it('accepts a track with and without nullable values', () => {
    expect(isTrack(track)).toBe(true)
    expect(isTrack({ ...track, albumArtUrl: 'a.jpg', isrc: 'AUAP09000045' })).toBe(true)
  })

  it.each([
    null,
    { ...track, provider: 'tidal' },
    { ...track, providerTrackId: '' },
    { ...track, title: 1 },
    { ...track, isrc: undefined },
    { ...track, albumArtUrl: 2 },
  ])('rejects %j', (value) => {
    expect(isTrack(value)).toBe(false)
  })
})
