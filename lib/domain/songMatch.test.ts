import { describe, expect, it } from 'vitest'
import { findDuplicate, normalizeSongText, sameSong } from './songMatch'
import { freeTextSong, type SongRef } from './songRef'

const song = (over: Partial<SongRef> & Pick<SongRef, 'title' | 'artist'>): SongRef => ({
  ...freeTextSong(over.title, over.artist),
  ...over,
})

describe('sameSong', () => {
  const matches: [string, SongRef, SongRef][] = [
    ['same ISRC, different titles',
      song({ title: 'A', artist: 'X', isrc: 'USABC1' }),
      song({ title: 'B', artist: 'Y', isrc: 'USABC1' })],
    ['same provider + track id',
      song({ title: 'A', artist: 'X', provider: 'spotify', providerTrackId: 't1' }),
      song({ title: 'B', artist: 'Y', provider: 'spotify', providerTrackId: 't1' })],
    ['feat. tail and diacritics',
      freeTextSong('Crazy In Love (feat. JAY-Z)', 'Beyoncé'),
      freeTextSong('crazy in love', 'Beyonce')],
    ['dash suffix and punctuation',
      freeTextSong('Mr. Brightside - Radio Edit', 'The Killers'),
      freeTextSong('Mr Brightside', 'The Killers')],
    ['trailing parenthetical',
      freeTextSong('September (Remastered 2011)', 'Earth, Wind & Fire'),
      freeTextSong('September', 'Earth, Wind & Fire')],
    ['group then dash suffix',
      freeTextSong('Song (Live) - Remastered 2011', 'A'), freeTextSong('Song', 'A')],
    ['dash then group suffix',
      freeTextSong('Song - Radio Edit (Live)', 'A'), freeTextSong('Song', 'A')],
    ['ISRC compare is case-insensitive',
      song({ title: 'A', artist: 'X', isrc: 'usabc1' }),
      song({ title: 'B', artist: 'Y', isrc: 'USABC1' })],
    ['different providers fall back to text',
      song({ title: 'Same', artist: 'Same', provider: 'spotify', providerTrackId: 'abc' }),
      song({ title: 'Same', artist: 'Same', provider: 'apple', providerTrackId: 'xyz' })],
    ['ISRC on one side only falls back to text',
      song({ title: 'September', artist: 'Earth Wind Fire', isrc: 'USABC1' }),
      freeTextSong('September', 'Earth Wind Fire')],
    ['different ISRCs, same normalized title and artist',
      song({ title: 'Shout', artist: 'Tears for Fears', isrc: 'GBAAA1' }),
      song({ title: 'Shout (Remastered 2011)', artist: 'Tears for Fears', isrc: 'GBAAA2' })],
  ]
  it.each(matches)('matches: %s', (_n, a, b) => {
    expect(sameSong(a, b)).toBe(true)
    expect(sameSong(b, a)).toBe(true)
  })

  const nonMatches: [string, SongRef, SongRef][] = [
    ['same provider, different ids, different text',
      song({ title: 'One', artist: 'A', provider: 'spotify', providerTrackId: 't1' }),
      song({ title: 'Two', artist: 'B', provider: 'spotify', providerTrackId: 't2' })],
    ['different ISRCs, different text',
      song({ title: 'One', artist: 'A', isrc: 'USABC1' }),
      song({ title: 'Two', artist: 'B', isrc: 'USABC2' })],
    ['same title, different artist',
      freeTextSong('Love Story', 'Taylor Swift'),
      freeTextSong('Love Story', 'Indila')],
    ['prefix title', freeTextSong('Shout', 'Tears for Fears'), freeTextSong('Shout Out', 'Tears for Fears')],
  ]
  it.each(nonMatches)('does not match: %s', (_n, a, b) => {
    expect(sameSong(a, b)).toBe(false)
  })
})

describe('normalizeSongText', () => {
  it('strips feat tails, groups, suffixes, punctuation', () => {
    expect(normalizeSongText('Song [Live] (Remix) ft. Someone')).toBe('song')
    expect(normalizeSongText('  Hello,   World!  ')).toBe('hello world')
  })
  it('keeps a title that is entirely parenthetical', () => {
    expect(normalizeSongText('(Untitled)')).toBe('untitled')
  })
})

describe('findDuplicate', () => {
  const list = [freeTextSong('September', 'Earth Wind Fire'), freeTextSong('Shout', 'Isley Brothers')]
  it('finds a free-text match', () => {
    expect(findDuplicate(list, freeTextSong('september (remastered)', 'Earth Wind Fire'))).toBe(list[0])
  })
  it('returns null when none', () => {
    expect(findDuplicate(list, freeTextSong('Africa', 'Toto'))).toBeNull()
  })
})
