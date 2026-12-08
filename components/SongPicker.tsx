'use client'

import * as React from 'react'
import { Button } from '@/components/ui/button'
import { ClearableInput } from '@/components/patterns/ClearableInput'
import { FallbackStepToggle, useFallbackStep } from '@/components/patterns/FallbackStep'
import type { Track } from '@/lib/domain/musicCatalog'
import { freeTextSong, songRefFromTrack, type SongRef } from '@/lib/domain/songRef'
import { songSearchQuery } from './songSearchQuery'

const DEBOUNCE_MS = 300
const EMPTY_FALLBACK = { artist: '' }

export type SongPickerProps = {
  onPick: (song: SongRef) => void
  placeholder?: string
}

// Doc 01: catalog search first; typing a song that isn't listed is a reversible step (S2).
export function SongPicker({ onPick, placeholder = 'Search for a song' }: SongPickerProps) {
  const [tracks, setTracks] = React.useState<Track[]>([])
  const step = useFallbackStep({
    emptyFallback: EMPTY_FALLBACK,
    onCommit: (title, { artist }) => {
      onPick(freeTextSong(title, artist))
      setTracks([])
    },
  })
  const artistHintId = React.useId()

  const q = songSearchQuery(step.primary, step.fallback.artist)

  React.useEffect(() => {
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
  }, [q])

  const visibleTracks = q ? tracks : []

  const missingArtist = step.mode === 'manual' && step.missing.includes('artist')

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <ClearableInput
          {...step.primaryProps}
          value={step.primary}
          onValueChange={step.setPrimary}
          clearLabel="Clear song search"
          placeholder={placeholder}
          aria-label="Song title"
          containerClassName="flex-1"
        />
        <FallbackStepToggle {...step.toggleProps} openLabel="Manual" backLabel="Search" />
      </div>
      {step.mode === 'manual' && (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <ClearableInput
              {...step.fallbackFieldProps('artist')}
              value={step.fallback.artist}
              onValueChange={(artist) => step.setFallback({ artist })}
              clearLabel="Clear artist"
              placeholder="Artist"
              aria-label="Artist"
              aria-describedby={missingArtist ? artistHintId : undefined}
              containerClassName="flex-1"
            />
            <Button {...step.commitProps} className="h-11 shrink-0 px-4 lg:h-8">
              Add
            </Button>
          </div>
          {missingArtist && (
            <p id={artistHintId} className="text-xs text-muted-foreground">
              Add the artist to save a song that isn&apos;t in the catalog
            </p>
          )}
        </div>
      )}
      {visibleTracks.length > 0 && (
        <ul className="flex flex-col gap-1">
          {visibleTracks.map((t) => (
            <li key={t.providerTrackId}>
              <button
                type="button"
                className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-sm hover:bg-muted"
                onClick={() => {
                  onPick(songRefFromTrack(t))
                  setTracks([])
                  step.reset()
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
