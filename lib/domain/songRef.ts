import { z } from 'zod'
import type { Track } from './musicCatalog'

const required = z.string().trim().min(1)
const nullable = z.string().nullable().default(null).catch(null)

// Title and artist are the identity; an entry without them is dropped by the
// caller (parseSongRef returns null). Everything else degrades to null.
export const songRefSchema = z.object({
  title: required,
  artist: required,
  isrc: nullable,
  provider: nullable,
  providerTrackId: nullable,
  albumArtUrl: nullable,
})

export type SongRef = z.infer<typeof songRefSchema>

export function parseSongRef(raw: unknown): SongRef | null {
  const result = songRefSchema.safeParse(raw)
  return result.success ? result.data : null
}

export function songRefFromTrack(track: Track): SongRef {
  return {
    title: track.title,
    artist: track.artist,
    isrc: track.isrc,
    provider: track.provider,
    providerTrackId: track.providerTrackId,
    albumArtUrl: track.albumArtUrl,
  }
}

export function freeTextSong(title: string, artist: string): SongRef {
  return {
    title: title.trim(),
    artist: artist.trim(),
    isrc: null,
    provider: null,
    providerTrackId: null,
    albumArtUrl: null,
  }
}

export function songRefFromRequest(r: {
  spotifyTrackId: string
  isrc: string | null
  title: string
  artist: string
  albumArtUrl: string | null
}): SongRef {
  return {
    title: r.title,
    artist: r.artist,
    isrc: r.isrc,
    provider: 'spotify',
    providerTrackId: r.spotifyTrackId,
    albumArtUrl: r.albumArtUrl,
  }
}
