'use client'

import * as React from 'react'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { SongPicker } from '@/components/SongPicker'
import { RowEditorLayout } from '@/components/patterns/RowEditor'
import { HIGHLIGHT_CLASS, useTargetHighlight } from '@/components/patterns/TargetHighlight'
import { targetKey } from '@/lib/domain/planningTargets'
import { cn } from '@/lib/utils'
import { useChangesRail } from './ChangesPanel'
import type { EventSong, SongListKey } from '@/lib/domain/songLists'
import type { SongRef } from '@/lib/domain/songRef'

const LISTS: { key: SongListKey; title: string }[] = [
  { key: 'must_play', title: 'Must play' },
  { key: 'do_not_play', title: 'Do not play' },
]

function SongRow({
  entry,
  onRemove,
  onNote,
}: {
  entry: EventSong
  onRemove: () => void
  onNote: (note: string | null) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: entry.id })
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }
  const [note, setNote] = React.useState(entry.note ?? '')

  return (
    <li ref={setNodeRef} style={style} className="flex items-center gap-2">
      <button
        type="button"
        aria-label="Reorder song"
        className="cursor-grab touch-none px-1 text-muted-foreground"
        {...attributes}
        {...listeners}
      >
        ⠿
      </button>
      <span className="min-w-0 flex-1 truncate text-sm">
        {entry.song.title} <span className="text-muted-foreground">{entry.song.artist}</span>
      </span>
      {entry.source === 'client' && (
        <span className="rounded border px-1.5 text-xs text-muted-foreground">Couple</span>
      )}
      <Input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        onBlur={() => {
          const next = note.trim() || null
          if (next !== entry.note) onNote(next)
        }}
        placeholder="Note"
        aria-label={`Note for ${entry.song.title}`}
        className="w-40"
      />
      <Button type="button" variant="outline" size="icon-sm" aria-label={`Remove ${entry.song.title}`} onClick={onRemove}>
        ✕
      </Button>
    </li>
  )
}

function SongList({
  eventId,
  list,
  title,
  songs,
  setSongs,
}: {
  eventId: string
  list: SongListKey
  title: string
  songs: EventSong[]
  setSongs: React.Dispatch<React.SetStateAction<EventSong[]>>
}) {
  const [error, setError] = React.useState<string | null>(null)
  const dndId = React.useId()
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )
  const { attach, highlighted, targetProps } = useTargetHighlight<HTMLElement>(targetKey.songList(list))
  const entries = songs.filter((s) => s.list === list).sort((a, b) => a.position - b.position)
  const ids = entries.map((e) => e.id)

  async function add(song: SongRef) {
    setError(null)
    const res = await fetch(`/api/dj/${eventId}/songs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ list, song }),
    })
    if (res.status === 409) return setError('Already on this list')
    if (!res.ok) return setError('Could not add the song.')
    const { id } = (await res.json()) as { id: string }
    setSongs((prev) => [
      ...prev,
      { id, list, song, note: null, source: 'dj', position: Math.max(-1, ...prev.filter((s) => s.list === list).map((s) => s.position)) + 1 },
    ])
  }

  async function remove(id: string) {
    setError(null)
    const res = await fetch(`/api/dj/${eventId}/songs/${id}`, { method: 'DELETE' })
    if (!res.ok) return setError('Could not remove the song.')
    setSongs((prev) => prev.filter((s) => s.id !== id))
  }

  async function saveNote(id: string, note: string | null) {
    setError(null)
    const res = await fetch(`/api/dj/${eventId}/songs/${id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ note }),
    })
    if (!res.ok) return setError('Could not save the note.')
    setSongs((prev) => prev.map((s) => (s.id === id ? { ...s, note } : s)))
  }

  async function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return
    const from = ids.indexOf(String(active.id))
    const to = ids.indexOf(String(over.id))
    if (from === -1 || to === -1) return

    const previous = songs
    const orderedIds = arrayMove(ids, from, to)
    setError(null)
    setSongs((prev) =>
      prev.map((s) => (s.list === list ? { ...s, position: orderedIds.indexOf(s.id) } : s))
    )
    const res = await fetch(`/api/dj/${eventId}/songs/reorder`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ list, orderedIds }),
    })
    if (!res.ok) {
      setSongs(previous)
      setError('Could not save the new song order.')
    }
  }

  return (
    <section
      ref={attach}
      aria-label={title}
      {...targetProps}
      className={cn('-m-2 flex flex-col gap-2 rounded-lg p-2', highlighted && HIGHLIGHT_CLASS)}
    >
      <h3 className="text-sm font-medium">{title}</h3>
      <SongPicker onPick={add} />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ul className="flex flex-col gap-1">
            {entries.map((entry) => (
              <SongRow
                key={entry.id}
                entry={entry}
                onRemove={() => remove(entry.id)}
                onNote={(note) => saveNote(entry.id, note)}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </section>
  )
}

export function SongsSection({ eventId, initialSongs }: { eventId: string; initialSongs: EventSong[] }) {
  const [songs, setSongs] = React.useState(initialSongs)
  const rail = useChangesRail()

  // S5 exception: a song's note is one short line, so it stays inline and there's no row editor.
  return (
    <RowEditorLayout editor={null} editorOpen={false} aside={rail}>
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>Songs</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {LISTS.map(({ key, title }) => (
          <SongList key={key} eventId={eventId} list={key} title={title} songs={songs} setSongs={setSongs} />
        ))}
      </CardContent>
    </Card>
    </RowEditorLayout>
  )
}
