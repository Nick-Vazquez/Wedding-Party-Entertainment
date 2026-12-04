'use client'

import { useEffect, useRef, useState } from 'react'
import { useDeviceState } from '@/components/useDeviceState'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

type Match = { id: string; name: string; tableId: string | null; tableLabel: string | null; similarity: number }
type Result = { guestName: string; tableLabel: string | null; floorplanUrl: string | null }

export default function FindClient({ eventId, eventCode }: { eventId: string; eventCode: string }) {
  const { state, update } = useDeviceState(eventId, eventCode)
  const guestId = state?.guestId ?? null

  // Tagged with the guest it answers, so a result for a previous pick is never shown.
  const [lookup, setLookup] = useState<{ guestId: string; result: Result | null } | null>(null)
  const [checkError, setCheckError] = useState(false)
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<Match[]>([])
  const [searchError, setSearchError] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!guestId) return
    fetch(`/api/guests/${guestId}?eventCode=${encodeURIComponent(eventCode)}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: Result | null) => {
        if (!data) update({ guestId: null, guestName: null })
        else setLookup({ guestId, result: data })
      })
      .catch(() => {
        setCheckError(true)
        setLookup({ guestId, result: null })
      })
  }, [guestId, eventCode, update])

  const checked = guestId !== null && lookup?.guestId === guestId
  const result = checked ? lookup.result : null

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (query.trim().length < 2) return
    debounceRef.current = setTimeout(() => {
      fetch(`/api/guests/search?eventCode=${encodeURIComponent(eventCode)}&q=${encodeURIComponent(query)}`)
        .then((response) => response.json())
        .then((data) => setMatches(data.matches ?? []))
        .catch(() => setSearchError(true))
    }, 250)
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [query, eventCode])

  function handleQueryChange(value: string) {
    setQuery(value)
    setSearchError(false)
    if (value.trim().length < 2) {
      setMatches([])
    }
  }

  function pickMatch(match: Match) {
    setCheckError(false)
    update({ guestId: match.id, guestName: match.name })
  }

  function searchAnotherName() {
    update({ guestId: null, guestName: null })
    setLookup(null)
    setQuery('')
    setMatches([])
  }

  if (!state || (guestId && !checked))
    return (
      <main className="mx-auto flex max-w-lg flex-col gap-4 p-4">
        <p className="text-sm text-muted-foreground">Loading...</p>
      </main>
    )

  if (result) {
    return (
      <main className="mx-auto flex max-w-lg flex-col gap-4 p-4">
        <Card className="gap-3 p-4">
          <h1 className="text-xl font-semibold">{result.guestName}</h1>
          {result.tableLabel ? (
            <p className="text-sm">Table: {result.tableLabel}</p>
          ) : (
            <p className="text-sm text-muted-foreground">No table assigned yet.</p>
          )}
          {result.tableLabel && (result.floorplanUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={result.floorplanUrl}
              alt={`${result.tableLabel} floorplan`}
              className="w-full rounded-md"
            />
          ) : (
            <p className="text-sm text-muted-foreground">Map coming soon.</p>
          ))}
        </Card>
        <Button variant="outline" onClick={searchAnotherName} className="self-start">
          Not you? Search another name
        </Button>
      </main>
    )
  }

  return (
    <main className="mx-auto flex max-w-lg flex-col gap-4 p-4">
      <h1 className="text-xl font-semibold">Find your table</h1>
      {checkError && <p className="text-sm text-destructive">Couldn&apos;t reach the server, try again.</p>}
      <Input
        value={query}
        onChange={(e) => handleQueryChange(e.target.value)}
        placeholder="Type your name"
      />
      <div className="flex flex-col gap-2">
        {matches.map((m) => (
          <Card key={m.id} className="p-0">
            <Button
              variant="ghost"
              onClick={() => pickMatch(m)}
              className="h-auto w-full justify-start px-3 py-2 text-left"
            >
              {m.name} — {m.tableLabel ?? 'unassigned'}
            </Button>
          </Card>
        ))}
      </div>
      {searchError && <p className="text-sm text-destructive">Couldn&apos;t reach the server, try again.</p>}
      {!searchError && query.trim().length >= 2 && matches.length === 0 && (
        <p className="text-sm text-muted-foreground">No match, try again.</p>
      )}
    </main>
  )
}
