'use client'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SongPicker } from '@/components/SongPicker'
import type { SongRef } from '@/lib/domain/songRef'

export type MomentSongAnswer = { song: SongRef | null; note: string }

type Props = {
  labelledBy: string
  value: MomentSongAnswer
  allowNote: boolean
  onChange: (value: MomentSongAnswer) => void
}

export function MomentSongInput({ labelledBy, value, allowNote, onChange }: Props) {
  return (
    <div className="flex flex-col gap-2">
      {value.song ? (
        <div className="flex items-center gap-2 rounded-lg border px-2 py-1">
          <span className="min-w-0 flex-1 truncate text-sm" data-testid="picked-song">
            {value.song.title} <span className="text-muted-foreground">{value.song.artist}</span>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Change ${value.song.title}`}
            onClick={() => onChange({ ...value, song: null })}
          >
            Change
          </Button>
        </div>
      ) : (
        <SongPicker onPick={(song) => onChange({ ...value, song })} />
      )}
      {allowNote && (
        <Input
          aria-label="Note for your DJ"
          aria-describedby={labelledBy}
          placeholder="Note for your DJ (optional)"
          value={value.note}
          maxLength={200}
          className="h-10"
          onChange={(e) => onChange({ ...value, note: e.target.value })}
        />
      )}
    </div>
  )
}
