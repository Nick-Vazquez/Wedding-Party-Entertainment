import { z } from 'zod'
import type { Track } from './musicCatalog'

const MAX_TEXT = 200
const required = z.string().trim().min(1).max(MAX_TEXT)

// The limit counts UTF-16 units; iterating by code point never splits a surrogate pair.
export function truncateSongText(text: string): string {
  let out = ''
  for (const char of text) {
    if (out.length + char.length > MAX_TEXT) break
    out += char
  }
  return out
}
const nullableText = (max: number) => z.string().max(max).nullable().default(null).catch(null)
// https only: the URL is rendered as an <img src> on pages the DJ and guests open.
const artUrl = z
  .string()
  .max(2048)
  .refine((u) => {
    try {
      return new URL(u).protocol === 'https:'
    } catch {
      return false
    }
  })
  .nullable()
  .default(null)
  .catch(null)

// Title and artist are the identity; an entry without them is dropped by the
// caller (parseSongRef returns null). Everything else degrades to null.
export const songRefSchema = z.object({
  title: required,
  artist: required,
  isrc: nullableText(20),
  provider: nullableText(40),
  providerTrackId: nullableText(100),
  albumArtUrl: artUrl,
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
