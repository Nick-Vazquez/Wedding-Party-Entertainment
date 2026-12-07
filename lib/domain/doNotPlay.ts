import { sameSong } from './songMatch'
import { songRefFromRequest } from './songRef'
import type { EventSong } from './songLists'

export function flagDoNotPlay<
  R extends {
    id: string
    spotifyTrackId: string
    isrc: string | null
    title: string
    artist: string
    albumArtUrl: string | null
  },
>(requests: R[], doNotPlay: EventSong[]): Map<string, { note: string | null }> {
  const flags = new Map<string, { note: string | null }>()
  for (const r of requests) {
    const ref = songRefFromRequest(r)
    const hit = doNotPlay.find((e) => sameSong(e.song, ref))
    if (hit) flags.set(r.id, { note: hit.note })
  }
  return flags
}
