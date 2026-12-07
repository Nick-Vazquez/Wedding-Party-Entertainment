import { describe, it, expect } from 'vitest'
import { flagDoNotPlay } from './doNotPlay'
import type { EventSong } from './songLists'

const req = (o: Partial<{ id: string; isrc: string | null; title: string; artist: string }> = {}) => ({
  id: 'r1',
  spotifyTrackId: 'sp1',
  isrc: null,
  title: 'Shout',
  artist: 'Tears for Fears',
  albumArtUrl: null,
  ...o,
})

const entry = (song: Partial<EventSong['song']>, note: string | null = null): EventSong => ({
  id: 'e1',
  list: 'do_not_play',
  song: { title: 'x', artist: 'y', isrc: null, provider: null, providerTrackId: null, albumArtUrl: null, ...song },
  note,
  source: 'dj',
  position: 0,
})

describe('flagDoNotPlay', () => {
  it('flags by ISRC and carries the note', () => {
    const out = flagDoNotPlay([req({ isrc: 'USABC1' })], [entry({ isrc: 'usabc1' }, 'client hates it')])
    expect(out.get('r1')).toEqual({ note: 'client hates it' })
  })

  it('flags a free-text entry by normalized title and artist', () => {
    const out = flagDoNotPlay([req()], [entry({ title: 'shout', artist: 'Tears For Fears' })])
    expect(out.get('r1')).toEqual({ note: null })
  })

  it('flags a different Spotify id and ISRC with the same title and artist', () => {
    const out = flagDoNotPlay(
      [req({ isrc: 'USABC1' })],
      [entry({ title: 'Shout', artist: 'Tears for Fears', isrc: 'USXYZ9', provider: 'spotify', providerTrackId: 'other' })],
    )
    expect(out.get('r1')).toEqual({ note: null })
  })

  it('does not flag unrelated songs', () => {
    expect(flagDoNotPlay([req()], [entry({ title: 'Other', artist: 'Someone' })]).size).toBe(0)
  })

  it('returns an empty map for an empty list', () => {
    expect(flagDoNotPlay([req()], []).size).toBe(0)
  })
})
