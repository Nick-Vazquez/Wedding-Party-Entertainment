export type Track = {
  provider: 'spotify'
  providerTrackId: string
  title: string
  artist: string
  albumArtUrl: string | null
  isrc: string | null
}

export interface MusicCatalog {
  search(query: string): Promise<Track[]>
}

const isNullableString = (v: unknown) => v === null || typeof v === 'string'

export function isTrack(value: unknown): value is Track {
  if (typeof value !== 'object' || value === null) return false
  const t = value as Record<string, unknown>
  return (
    t.provider === 'spotify' &&
    typeof t.providerTrackId === 'string' &&
    t.providerTrackId.length > 0 &&
    typeof t.title === 'string' &&
    typeof t.artist === 'string' &&
    isNullableString(t.albumArtUrl) &&
    isNullableString(t.isrc)
  )
}
