import { z } from 'zod'
import { parseSongRef, type SongRef } from './songRef'

export type SongListKey = 'must_play' | 'do_not_play'

export type EventSong = {
  id: string
  list: SongListKey
  song: SongRef
  note: string | null
  source: 'dj' | 'client'
  position: number
}

const rowSchema = z.object({
  id: z.string(),
  list: z.enum(['must_play', 'do_not_play']),
  song: z.unknown(),
  note: z.string().nullable().catch(null),
  source: z.enum(['dj', 'client']),
  position: z.number().int(),
})

// Invalid rows are dropped, not fatal. Output is ordered by position.
export function parseEventSongRows(rows: unknown[]): EventSong[] {
  const out: EventSong[] = []
  for (const raw of rows) {
    const row = rowSchema.safeParse(raw)
    if (!row.success) continue
    const song = parseSongRef(row.data.song)
    if (!song) continue
    out.push({ ...row.data, song })
  }
  return out.sort((a, b) => a.position - b.position)
}
