import { describe, expect, it } from 'vitest'
import { parseEventSongRows } from './songLists'

const song = { title: 'Song', artist: 'Artist' }
const row = (over: Record<string, unknown> = {}) => ({
  id: 'a',
  list: 'must_play',
  song,
  note: null,
  source: 'dj',
  position: 0,
  ...over,
})

describe('parseEventSongRows', () => {
  it('drops rows whose song fails parseSongRef', () => {
    const out = parseEventSongRows([row({ id: 'a' }), row({ id: 'b', song: { title: '' } })])
    expect(out.map((r) => r.id)).toEqual(['a'])
  })

  it('orders by position', () => {
    const out = parseEventSongRows([
      row({ id: 'a', position: 2 }),
      row({ id: 'b', position: 0 }),
      row({ id: 'c', position: 1 }),
    ])
    expect(out.map((r) => r.id)).toEqual(['b', 'c', 'a'])
  })

  it('drops rows with an unknown source', () => {
    const out = parseEventSongRows([row({ id: 'a', source: 'guest' }), row({ id: 'b', source: 'client' })])
    expect(out.map((r) => r.id)).toEqual(['b'])
  })

  it('fills song defaults and nulls a bad note', () => {
    const [r] = parseEventSongRows([row({ note: 5 })])
    expect(r.note).toBeNull()
    expect(r.song.isrc).toBeNull()
  })
})
