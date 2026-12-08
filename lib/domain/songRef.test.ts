import { describe, expect, it } from 'vitest'
import type { Track } from './musicCatalog'
import { freeTextSong, parseSongRef, songRefFromRequest, songRefFromTrack, truncateSongText } from './songRef'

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

describe('parseSongRef limits', () => {
  const base = { title: 'a', artist: 'b' }
  it('accepts title/artist at 200 and rejects 201', () => {
    expect(parseSongRef({ title: 'x'.repeat(200), artist: 'b' })).not.toBeNull()
    expect(parseSongRef({ title: 'x'.repeat(201), artist: 'b' })).toBeNull()
    expect(parseSongRef({ title: 'a', artist: 'x'.repeat(201) })).toBeNull()
  })
  it('measures title length after trim', () => {
    expect(parseSongRef({ title: ` ${'x'.repeat(200)} `, artist: 'b' })).not.toBeNull()
  })
  it.each([
    ['isrc', 20],
    ['provider', 40],
    ['providerTrackId', 100],
  ])('nulls %s over %i chars and keeps it at the limit', (key, max) => {
    expect(parseSongRef({ ...base, [key]: 'x'.repeat(max) })?.[key as 'isrc']).toBe('x'.repeat(max))
    expect(parseSongRef({ ...base, [key]: 'x'.repeat(max + 1) })?.[key as 'isrc']).toBeNull()
  })
  it('keeps https album art and nulls everything else', () => {
    expect(parseSongRef({ ...base, albumArtUrl: 'https://img/x.jpg' })?.albumArtUrl).toBe('https://img/x.jpg')
    for (const u of ['http://img/x.jpg', 'javascript:alert(1)', 'data:image/png;base64,AA', 'not a url', 'https://a/' + 'x'.repeat(2048)]) {
      expect(parseSongRef({ ...base, albumArtUrl: u })?.albumArtUrl).toBeNull()
    }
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

describe('truncateSongText', () => {
  it('drops an emoji that would straddle the limit instead of splitting it', () => {
    const out = truncateSongText(`${'x'.repeat(199)}💍tail`)
    expect(out).toBe('x'.repeat(199))
    expect(parseSongRef({ title: out, artist: out })).not.toBeNull()
  })

  it('keeps an emoji that ends exactly on the limit', () => {
    expect(truncateSongText(`${'x'.repeat(198)}💍tail`)).toBe(`${'x'.repeat(198)}💍`)
  })

  it('leaves short text alone', () => {
    expect(truncateSongText('At Last 💍')).toBe('At Last 💍')
  })
})

describe('songRefFromRequest', () => {
  it('maps spotify request fields', () => {
    expect(
      songRefFromRequest({ spotifyTrackId: 's1', isrc: null, title: 'T', artist: 'A', albumArtUrl: null }),
    ).toEqual({ title: 'T', artist: 'A', isrc: null, provider: 'spotify', providerTrackId: 's1', albumArtUrl: null })
  })
})
