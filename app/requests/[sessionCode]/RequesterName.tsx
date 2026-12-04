'use client'

import { useRef, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import type { DeviceState } from '@/lib/domain/guestIdentity'
import { MAX_REQUESTER_NAME_LENGTH, normalizeRequesterName } from '@/lib/domain/requester'

type Match = { id: string; name: string }
type Identity = Pick<DeviceState, 'guestId' | 'guestName'>

export default function RequesterName({
  eventCode,
  name,
  onSave,
}: {
  eventCode: string
  name: string | null
  onSave: (identity: Identity) => void
}) {
  const [editing, setEditing] = useState(false)
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<Match[]>([])
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latestQuery = useRef('')

  function changeQuery(value: string) {
    setQuery(value)
    latestQuery.current = value
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (value.trim().length < 2) {
      setMatches([])
      return
    }
    debounceRef.current = setTimeout(async () => {
      const found: Match[] = await fetch(
        `/api/guests/search?eventCode=${encodeURIComponent(eventCode)}&q=${encodeURIComponent(value)}`
      )
        .then((response) => response.json())
        .then((data) => data.matches ?? [])
        .catch(() => [])
      // A slow response for an older query must not replace newer matches.
      if (latestQuery.current === value) setMatches(found)
    }, 250)
  }

  function close() {
    changeQuery('')
    setEditing(false)
  }

  function save(identity: Identity) {
    onSave(identity)
    close()
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const typed = normalizeRequesterName(query)
    if (typed) save({ guestId: null, guestName: typed })
  }

  if (!editing) {
    return (
      <p className="text-sm text-muted-foreground">
        {name && <>Requesting as {name} · </>}
        <Button variant="link" onClick={() => setEditing(true)} className="h-auto p-0 text-muted-foreground underline">
          {name ? 'Change' : 'Add your name'}
        </Button>
      </p>
    )
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Input
          value={query}
          onChange={(e) => changeQuery(e.target.value)}
          placeholder="Your name"
          aria-label="Your name"
          maxLength={MAX_REQUESTER_NAME_LENGTH}
          autoFocus
        />
        <Button type="submit" disabled={!query.trim()}>
          Save
        </Button>
        <Button type="button" variant="ghost" onClick={close}>
          Cancel
        </Button>
      </div>
      {matches.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground">Is this you?</p>
          {matches.map((m) => (
            <Button
              key={m.id}
              type="button"
              variant="ghost"
              onClick={() => save({ guestId: m.id, guestName: m.name })}
              className="h-auto justify-start px-2 py-1 text-left"
            >
              {m.name}
            </Button>
          ))}
        </div>
      )}
    </form>
  )
}
