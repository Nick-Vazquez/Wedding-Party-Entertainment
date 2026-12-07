import { describe, expect, it } from 'vitest'
import type { Track } from './musicCatalog'
import { freeTextSong, parseSongRef, songRefFromRequest, songRefFromTrack } from './songRef'

const track: Track = {
  provider: 'spotify',
  providerTrackId: 'abc',
  title: 'At Last',
  artist: 'Etta James',
  albumArtUrl: 'https://img/x.jpg',
  isrc: 'USXYZ',
}

describe('parseSongRef', () => {
  it.each([null, {}, { title: '', artist: 'x' }, { title: 'x', artist: '  ' }, 'str', 5])(
    'returns null for %j',
    (raw) => expect(parseSongRef(raw)).toBeNull(),
  )

  it('fills missing nullable fields with null', () => {
    expect(parseSongRef({ title: 'At Last', artist: 'Etta James' })).toEqual({
      title: 'At Last',
      artist: 'Etta James',
      isrc: null,
      provider: null,
      providerTrackId: null,
      albumArtUrl: null,
    })
  })

  it('round-trips songRefFromTrack', () => {
    const ref = songRefFromTrack(track)
    expect(parseSongRef(ref)).toEqual(ref)
    expect(ref.providerTrackId).toBe('abc')
  })

  it('nulls malformed optional fields instead of failing', () => {
    expect(parseSongRef({ title: 'a', artist: 'b', isrc: 5 })?.isrc).toBeNull()
  })
})

describe('freeTextSong', () => {
  it('trims and leaves provider fields null', () => {
    expect(freeTextSong(' At Last ', 'Etta James')).toEqual({
      title: 'At Last',
      artist: 'Etta James',
      isrc: null,
      provider: null,
      providerTrackId: null,
      albumArtUrl: null,
    })
  })
})

describe('songRefFromRequest', () => {
  it('maps spotify request fields', () => {
    expect(
      songRefFromRequest({ spotifyTrackId: 's1', isrc: null, title: 'T', artist: 'A', albumArtUrl: null }),
    ).toEqual({ title: 'T', artist: 'A', isrc: null, provider: 'spotify', providerTrackId: 's1', albumArtUrl: null })
  })
})
