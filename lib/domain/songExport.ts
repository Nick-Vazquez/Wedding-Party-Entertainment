import { formatPlannedMinutes, type RunOfShowItem } from './runOfShow'
import type { EventSong, SongListKey } from './songLists'
import type { SongRef } from './songRef'

export type ExportSection = 'run_of_show' | 'must_play' | 'requests' | 'do_not_play'

export const EXPORT_SECTIONS: { key: ExportSection; label: string }[] = [
  { key: 'run_of_show', label: 'Run of show' },
  { key: 'must_play', label: 'Must-play' },
  { key: 'requests', label: 'Requests' },
  { key: 'do_not_play', label: 'Do not play' },
]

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

const isLinked = (s: SongRef) => Boolean(s.isrc || (s.provider && s.providerTrackId))

// Deliberately not sameSong: that merges remixes and live versions, which an
// export must keep. Two linked songs can share a title (clean and explicit), so
// title and artist only count when one side has no identifier.
function isExactDuplicate(a: SongRef, b: SongRef): boolean {
  if (a.isrc && b.isrc && a.isrc.toLowerCase() === b.isrc.toLowerCase()) return true
  if (a.provider && a.providerTrackId && a.provider === b.provider && a.providerTrackId === b.providerTrackId) {
    return true
  }
  if (isLinked(a) && isLinked(b)) return false
  return normalize(a.title) === normalize(b.title) && normalize(a.artist) === normalize(b.artist)
}

// Returns a copy: a dropped duplicate may be the only linked version.
function fillMissing(kept: SongRef, dropped: SongRef): SongRef {
  const link = !(kept.provider && kept.providerTrackId) && dropped.provider && dropped.providerTrackId ? dropped : kept
  return {
    ...kept,
    isrc: kept.isrc || dropped.isrc,
    provider: link.provider,
    providerTrackId: link.providerTrackId,
    albumArtUrl: kept.albumArtUrl || dropped.albumArtUrl,
  }
}

// `kept` is shared by the sections that de-duplicate against each other.
// Run-of-show rows are never dropped: each moment needs its song.
function appendRows(kept: ExportRow[], section: ExportSection, entries: Entry[]): void {
  let order = 0
  for (const entry of entries) {
    const match =
      section === 'run_of_show' ? undefined : kept.find((row) => isExactDuplicate(row.song, entry.song))
    if (match) {
      match.song = fillMissing(match.song, entry.song)
      match.note = match.note || entry.note
    } else {
      kept.push({ section, order: ++order, ...entry })
    }
  }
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

  const playable: ExportRow[] = []
  appendRows(playable, 'run_of_show', runOfShow)
  appendRows(playable, 'must_play', list('must_play'))
  appendRows(playable, 'requests', requests)
  const blocked: ExportRow[] = []
  appendRows(blocked, 'do_not_play', list('do_not_play'))
  return [...playable, ...blocked]
}

// Each song once, even when several moments use it.
export function playlistSongs(rows: ExportRow[]): SongRef[] {
  const songs: SongRef[] = []
  for (const { section, song } of rows) {
    if (section === 'do_not_play') continue
    const i = songs.findIndex((s) => isExactDuplicate(s, song))
    if (i === -1) songs.push(song)
    else songs[i] = fillMissing(songs[i], song)
  }
  return songs
}
