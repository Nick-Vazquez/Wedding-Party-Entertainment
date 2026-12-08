import { describe, expect, it } from 'vitest'
import type { RunOfShowItem } from './runOfShow'
import { buildSongExport, playlistSongs, type ExportRow } from './songExport'
import type { EventSong, SongListKey } from './songLists'
import { freeTextSong, type SongRef } from './songRef'

const song = (title: string, over: Partial<SongRef> = {}): SongRef => ({
  ...freeTextSong(title, 'Artist'),
  ...over,
})

const item = (position: number, s: SongRef | null, over: Partial<RunOfShowItem> = {}): RunOfShowItem => ({
  id: `i${position}`,
  position,
  title: `Moment ${position}`,
  momentKey: null,
  plannedMinutes: null,
  durationMinutes: null,
  pinned: false,
  song: s,
  songNote: null,
  people: [],
  script: null,
  cue: null,
  vendors: [],
  vendorNotes: null,
  djNotes: null,
  updatedAt: '',
  ...over,
})

const listed = (list: SongListKey, position: number, s: SongRef, over: Partial<EventSong> = {}): EventSong => ({
  id: `${list}${position}`,
  list,
  song: s,
  note: null,
  source: 'client',
  position,
  ...over,
})

const request = (s: SongRef, votes = 0, requestedAt = '2026-01-01T00:00:00+00:00') => ({
  song: s,
  votes,
  requestedAt,
})

const build = (input: Partial<Parameters<typeof buildSongExport>[0]>) =>
  buildSongExport({ items: [], songs: [], requests: [], ...input })

const titles = (rows: ExportRow[]) => rows.map((r) => r.song.title)

describe('buildSongExport', () => {
  it('returns [] for empty input', () => {
    expect(build({})).toEqual([])
  })

  it('orders sections and restarts order at 1 in each', () => {
    const rows = build({
      items: [item(0, song('A')), item(1, song('B'))],
      songs: [
        listed('do_not_play', 0, song('X')),
        listed('must_play', 0, song('C')),
        listed('must_play', 1, song('D')),
      ],
      requests: [request(song('E'))],
    })
    expect(rows.map((r) => [r.section, r.order, r.song.title])).toEqual([
      ['run_of_show', 1, 'A'],
      ['run_of_show', 2, 'B'],
      ['must_play', 1, 'C'],
      ['must_play', 2, 'D'],
      ['requests', 1, 'E'],
      ['do_not_play', 1, 'X'],
    ])
  })

  it('fills run-of-show rows from the item, by position, skipping items without a song', () => {
    const rows = build({
      items: [
        item(2, song('B')),
        item(1, null),
        item(0, song('A'), { title: 'First dance', plannedMinutes: 1170, songNote: 'fade at 2:00' }),
      ],
    })
    expect(rows).toHaveLength(2)
    expect(rows[0]).toEqual({
      section: 'run_of_show',
      order: 1,
      moment: 'First dance',
      plannedTime: '7:30 PM',
      song: song('A'),
      note: 'fade at 2:00',
      source: 'dj',
    })
    expect(rows[1]).toMatchObject({ order: 2, plannedTime: 'TBD', song: song('B') })
  })

  it('fills list and request rows', () => {
    const rows = build({
      songs: [
        listed('must_play', 0, song('C'), { note: 'for grandma' }),
        listed('do_not_play', 0, song('X'), { note: 'never', source: 'dj' }),
      ],
      requests: [request(song('E'), 3)],
    })
    const blank = { order: 1, moment: null, plannedTime: null }
    expect(rows).toEqual([
      { ...blank, section: 'must_play', song: song('C'), note: 'for grandma', source: 'client' },
      { ...blank, section: 'requests', song: song('E'), note: null, source: 'guest' },
      { ...blank, section: 'do_not_play', song: song('X'), note: 'never', source: 'dj' },
    ])
  })

  it('orders list songs by position', () => {
    const rows = build({
      songs: [
        listed('must_play', 1, song('B')),
        listed('do_not_play', 1, song('Y')),
        listed('must_play', 0, song('A')),
        listed('do_not_play', 0, song('X')),
      ],
    })
    expect(titles(rows)).toEqual(['A', 'B', 'X', 'Y'])
  })

  it('sorts requests by votes descending, then requestedAt, without mutating input', () => {
    const requests = [
      request(song('late'), 2, '2026-01-02T00:00:00+00:00'),
      request(song('low'), 1, '2026-01-01T00:00:00+00:00'),
      request(song('early'), 2, '2026-01-01T00:00:00+00:00'),
      request(song('top'), 5, '2026-01-03T00:00:00+00:00'),
    ]
    expect(titles(build({ requests }))).toEqual(['top', 'early', 'late', 'low'])
    expect(requests[0].song.title).toBe('late')
  })

  it.each<[string, SongRef, SongRef]>([
    ['ISRC in any case', song('A', { isrc: 'usxyz1' }), song('B', { isrc: 'USXYZ1' })],
    [
      'provider track ID',
      song('A', { provider: 'spotify', providerTrackId: 't1' }),
      song('B', { provider: 'spotify', providerTrackId: 't1' }),
    ],
    [
      'title and artist ignoring case and spacing',
      freeTextSong('At Last', 'Etta James'),
      { ...freeTextSong('x', 'x'), title: '  at   LAST ', artist: 'etta\tjames ' },
    ],
  ])('drops a later duplicate by %s, keeping the first', (_, first, second) => {
    const rows = build({
      items: [item(0, first)],
      songs: [listed('must_play', 0, second), listed('must_play', 1, song('other'))],
      requests: [request(second)],
    })
    expect(rows.map((r) => [r.section, r.order, r.song])).toEqual([
      ['run_of_show', 1, first],
      ['must_play', 1, song('other')],
    ])
  })

  it.each<[string, SongRef, SongRef]>([
    [
      'the same track ID from different providers',
      song('A', { provider: 'spotify', providerTrackId: '1' }),
      song('B', { provider: 'apple', providerTrackId: '1' }),
    ],
    ['the same title by another artist', freeTextSong('A', 'One'), freeTextSong('A', 'Two')],
    ['empty identifiers', song('A', { isrc: '' }), song('B', { isrc: '' })],
  ])('keeps both for %s', (_, a, b) => {
    expect(build({ items: [item(0, a), item(1, b)] })).toHaveLength(2)
  })

  it('gives every moment its own row when a song repeats, and one playlist entry', () => {
    const rows = build({
      items: [item(0, song('A')), item(1, song('A'))],
      songs: [listed('must_play', 0, song('A'))],
      requests: [request(song('A'))],
    })
    expect(rows.map((r) => [r.section, r.order, r.moment])).toEqual([
      ['run_of_show', 1, 'Moment 0'],
      ['run_of_show', 2, 'Moment 1'],
    ])
    expect(playlistSongs(rows)).toEqual([song('A')])
  })

  const linked = song('A', {
    isrc: 'ISRC1',
    provider: 'spotify',
    providerTrackId: 't1',
    albumArtUrl: 'https://img/a.jpg',
  })

  it('fills the kept row from a linked duplicate without mutating input', () => {
    const freeText = song('a')
    const rows = build({ items: [item(0, freeText)], requests: [request(linked)] })
    expect(rows).toHaveLength(1)
    expect(rows[0].song).toEqual({ ...linked, title: 'a' })
    expect(freeText).toEqual(song('a'))
  })

  it('keeps identifiers the kept song already has', () => {
    const first = song('A', { isrc: 'ISRC1', albumArtUrl: 'https://img/first.jpg' })
    const second = { ...linked, isrc: 'isrc1' }
    const rows = build({ items: [item(0, first)], songs: [listed('must_play', 0, second)] })
    expect(rows[0].song).toEqual({
      ...first,
      provider: 'spotify',
      providerTrackId: 't1',
    })
  })

  it('takes provider and track ID only as a pair', () => {
    const first = song('A', { provider: 'apple' })
    const rows = build({ items: [item(0, first)], requests: [request(linked)] })
    expect(rows[0].song).toMatchObject({ provider: 'spotify', providerTrackId: 't1' })
  })

  it('carries a note from a dropped duplicate only when the kept row has none', () => {
    const rows = build({
      items: [item(0, song('A')), item(1, song('B'), { songNote: 'mine' })],
      songs: [
        listed('must_play', 0, song('A'), { note: 'theirs' }),
        listed('must_play', 1, song('B'), { note: 'theirs' }),
      ],
    })
    expect(rows.map((r) => r.note)).toEqual(['theirs', 'mine'])
  })

  it('does not copy notes between moments', () => {
    const rows = build({ items: [item(0, song('A')), item(1, song('A'), { songNote: 'second' })] })
    expect(rows.map((r) => r.note)).toEqual([null, 'second'])
  })

  it.each<[string, Partial<SongRef>, Partial<SongRef>]>([
    [
      'different ISRCs and track IDs (clean vs explicit)',
      { isrc: 'CLEAN', provider: 'spotify', providerTrackId: 'c' },
      { isrc: 'EXPLICIT', provider: 'spotify', providerTrackId: 'e' },
    ],
    ['an ISRC on one and a track ID on the other', { isrc: 'X' }, { provider: 'spotify', providerTrackId: 'e' }],
  ])('keeps same title and artist with %s', (_, a, b) => {
    const rows = build({ songs: [listed('must_play', 0, song('A', a)), listed('must_play', 1, song('A', b))] })
    expect(rows).toHaveLength(2)
    expect(playlistSongs(rows)).toHaveLength(2)
  })

  it('matches by title and artist when only the first song is linked', () => {
    expect(build({ items: [item(0, linked)], requests: [request(song('a'))] })).toHaveLength(1)
  })

  it('keeps remixes, acoustic and live versions', () => {
    const versions = ['Song', 'Song (David Guetta Remix)', 'Song - Acoustic', 'Song (Live)'].map((t, i) =>
      song(t, { isrc: `ISRC${i}`, provider: 'spotify', providerTrackId: `t${i}` }),
    )
    const rows = build({ songs: versions.map((s, i) => listed('must_play', i, s)) })
    expect(titles(rows)).toEqual(versions.map((s) => s.title))
  })

  it('de-duplicates do-not-play only within its own section', () => {
    const rows = build({
      items: [item(0, song('A'))],
      songs: [listed('do_not_play', 0, song('A')), listed('do_not_play', 1, song('a'))],
    })
    expect(rows.map((r) => [r.section, r.order, r.song.title])).toEqual([
      ['run_of_show', 1, 'A'],
      ['do_not_play', 1, 'A'],
    ])
  })
})

describe('playlistSongs', () => {
  it('returns playable songs in order, excluding do-not-play', () => {
    const rows = build({
      items: [item(0, song('A'))],
      songs: [listed('do_not_play', 0, song('X')), listed('must_play', 0, song('B'))],
      requests: [request(song('C'))],
    })
    expect(playlistSongs(rows)).toEqual([song('A'), song('B'), song('C')])
  })

  it('fills a repeated moment song from its linked copy without mutating rows', () => {
    const linked = song('A', { provider: 'spotify', providerTrackId: 't1' })
    const rows = build({ items: [item(0, song('A')), item(1, linked)] })
    expect(playlistSongs(rows)).toEqual([linked])
    expect(rows[0].song).toEqual(song('A'))
  })
})
