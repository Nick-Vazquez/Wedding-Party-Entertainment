'use client'

import { Button } from '@/components/ui/button'
import { SongPicker } from '@/components/SongPicker'
import { findDuplicate } from '@/lib/domain/songMatch'
import type { SongRef } from '@/lib/domain/songRef'

type Props = {
  labelledBy: string
  songs: SongRef[]
  max: number
  onChange: (songs: SongRef[]) => void
}

export function SongListInput({ labelledBy, songs, max, onChange }: Props) {
  return (
    <div className="flex flex-col gap-2">
      {songs.length > 0 && (
        <ul aria-labelledby={labelledBy} className="flex flex-col gap-1">
          {songs.map((song, i) => (
            <li key={`${i}-${song.title}`} className="flex items-center gap-2 rounded-lg border px-2 py-1">
              <span className="min-w-0 flex-1 truncate text-sm">
                {song.title} <span className="text-muted-foreground">{song.artist}</span>
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove ${song.title}`}
                onClick={() => onChange(songs.filter((_, j) => j !== i))}
              >
                ✕
              </Button>
            </li>
          ))}
        </ul>
      )}
      {songs.length < max ? (
        <SongPicker
          onPick={(song) => {
            if (!findDuplicate(songs, song)) onChange([...songs, song])
          }}
        />
      ) : (
        <p className="text-sm text-muted-foreground">That&apos;s the most this list can hold.</p>
      )}
    </div>
  )
}
