'use client'

import * as React from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { Track } from '@/lib/domain/musicCatalog'
import { freeTextSong, songRefFromTrack, type SongRef } from '@/lib/domain/songRef'

const DEBOUNCE_MS = 300

export type SongPickerProps = {
  onPick: (song: SongRef) => void
  placeholder?: string
}

export function SongPicker({ onPick, placeholder = 'Search for a song' }: SongPickerProps) {
  const [query, setQuery] = React.useState('')
  const [artist, setArtist] = React.useState('')
  const [tracks, setTracks] = React.useState<Track[]>([])

  React.useEffect(() => {
    const q = query.trim()
    if (!q) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/music/search?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        if (!res.ok) return setTracks([])
        const body = (await res.json()) as { tracks?: Track[] }
        setTracks(body.tracks ?? [])
      } catch {
        // aborted or offline: typed entry still works
      }
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  function reset() {
    setQuery('')
    setArtist('')
    setTracks([])
  }

  const visibleTracks = query.trim() ? tracks : []
  const canUseTyped = query.trim() !== '' && artist.trim() !== ''

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          aria-label="Song title"
          className="flex-1"
        />
        <Input
          value={artist}
          onChange={(e) => setArtist(e.target.value)}
          placeholder="Artist (for typed songs)"
          aria-label="Artist"
          className="flex-1"
        />
        <Button
          type="button"
          variant="outline"
          disabled={!canUseTyped}
          onClick={() => {
            onPick(freeTextSong(query, artist))
            reset()
          }}
        >
          Use as typed
        </Button>
      </div>
      {visibleTracks.length > 0 && (
        <ul className="flex flex-col gap-1">
          {visibleTracks.map((t) => (
            <li key={t.providerTrackId}>
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-sm hover:bg-muted"
                onClick={() => {
                  onPick(songRefFromTrack(t))
                  reset()
                }}
              >
                {t.albumArtUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={t.albumArtUrl} alt="" className="size-8 rounded" />
                )}
                <span className="truncate">
                  {t.title} <span className="text-muted-foreground">{t.artist}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
