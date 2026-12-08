import { formatPlannedMinutes, type RunOfShowItem } from './runOfShow'
import type { EventSong, SongListKey } from './songLists'
import type { SongRef } from './songRef'

export type ExportSection = 'run_of_show' | 'must_play' | 'requests' | 'do_not_play'

export type ExportRow = {
  section: ExportSection
  order: number
  moment: string | null
  plannedTime: string | null
  song: SongRef
  note: string | null
  source: 'dj' | 'client' | 'guest'
}

type Entry = Omit<ExportRow, 'section' | 'order'>

const normalize = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()

// Deliberately not sameSong: that merges remixes and live versions, which an
// export must keep.
function isExactDuplicate(a: SongRef, b: SongRef): boolean {
  if (a.isrc && b.isrc && a.isrc.toLowerCase() === b.isrc.toLowerCase()) return true
  if (a.provider && a.providerTrackId && a.provider === b.provider && a.providerTrackId === b.providerTrackId) {
    return true
  }
  return normalize(a.title) === normalize(b.title) && normalize(a.artist) === normalize(b.artist)
}

// `seen` is shared by the sections that de-duplicate against each other.
function toRows(section: ExportSection, entries: Entry[], seen: SongRef[]): ExportRow[] {
  const rows: ExportRow[] = []
  for (const entry of entries) {
    if (seen.some((s) => isExactDuplicate(s, entry.song))) continue
    seen.push(entry.song)
    rows.push({ section, order: rows.length + 1, ...entry })
  }
  return rows
}

export function buildSongExport(input: {
  items: RunOfShowItem[]
  songs: EventSong[]
  requests: { song: SongRef; votes: number; requestedAt: string }[]
}): ExportRow[] {
  const runOfShow = [...input.items]
    .sort((a, b) => a.position - b.position)
    .flatMap((item): Entry[] =>
      item.song
        ? [
            {
              moment: item.title,
              plannedTime: formatPlannedMinutes(item.plannedMinutes),
              song: item.song,
              note: item.songNote,
              source: 'dj',
            },
          ]
        : [],
    )

  const list = (key: SongListKey): Entry[] =>
    input.songs
      .filter((s) => s.list === key)
      .sort((a, b) => a.position - b.position)
      .map((s) => ({ moment: null, plannedTime: null, song: s.song, note: s.note, source: s.source }))

  const requests = [...input.requests]
    .sort((a, b) => b.votes - a.votes || Date.parse(a.requestedAt) - Date.parse(b.requestedAt))
    .map((r): Entry => ({ moment: null, plannedTime: null, song: r.song, note: null, source: 'guest' }))

  const playable: SongRef[] = []
  return [
    ...toRows('run_of_show', runOfShow, playable),
    ...toRows('must_play', list('must_play'), playable),
    ...toRows('requests', requests, playable),
    ...toRows('do_not_play', list('do_not_play'), []),
  ]
}

export function playlistSongs(rows: ExportRow[]): SongRef[] {
  return rows.filter((r) => r.section !== 'do_not_play').map((r) => r.song)
}
