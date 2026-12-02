'use client'

import { useEffect, useRef, useState } from 'react'
import { resolveCachedGuest, type CachedGuest } from '@/lib/domain/guestIdentity'

type Match = { id: string; name: string; tableId: string | null; tableLabel: string | null; similarity: number }
type Result = { guestName: string; tableLabel: string | null; floorplanUrl: string | null }

// Scoped per event, same reasoning as PlayClient's tableStorageKey: a device
// that found its table at a previous event must not silently reuse that
// match here. Normalized to the same upper-cased form getEventByJoinCode
// resolves to, so /find/test01 and /find/TEST01 share one cache entry.
function guestStorageKey(eventCode: string) {
  return `guestId:${eventCode.toUpperCase()}`
}

export default function FindClient({ eventCode }: { eventCode: string }) {
  const initialResolved =
    typeof window === 'undefined'
      ? { state: 'absent' as const }
      : resolveCachedGuest(window.localStorage.getItem(guestStorageKey(eventCode)))

  const [cached, setCached] = useState<CachedGuest | null>(
    initialResolved.state === 'found' ? initialResolved.guest : null
  )
  const [result, setResult] = useState<Result | null>(null)
  // No cached guest means there's nothing to stale-check against the server,
  // so we can resolve this synchronously instead of bouncing through an
  // effect just to flip a boolean.
  const [staleChecked, setStaleChecked] = useState(initialResolved.state === 'absent')
  const [checkError, setCheckError] = useState(false)
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<Match[]>([])
  const [searchError, setSearchError] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!cached) return
    fetch(`/api/guests/${cached.guestId}?eventCode=${encodeURIComponent(eventCode)}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: Result | null) => {
        if (!data) {
          window.localStorage.removeItem(guestStorageKey(eventCode))
          setCached(null)
        } else {
          setResult(data)
        }
      })
      .catch(() => setCheckError(true))
      .finally(() => setStaleChecked(true))
  }, [cached, eventCode])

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
    const guest: CachedGuest = { guestId: match.id, guestName: match.name }
    window.localStorage.setItem(guestStorageKey(eventCode), JSON.stringify(guest))
    setCached(guest)
    setResult(null)
  }

  function searchAnotherName() {
    window.localStorage.removeItem(guestStorageKey(eventCode))
    setCached(null)
    setResult(null)
    setQuery('')
    setMatches([])
  }

  if (!staleChecked) return <main><p>Loading...</p></main>

  if (cached && result) {
    return (
      <main>
        <h1>{result.guestName}</h1>
        {result.tableLabel ? <p>Table: {result.tableLabel}</p> : <p>No table assigned yet.</p>}
        {result.tableLabel && (result.floorplanUrl
          ? <img src={result.floorplanUrl} alt={`${result.tableLabel} floorplan`} />
          : <p>Map coming soon.</p>)}
        <button onClick={searchAnotherName}>Not you? Search another name</button>
      </main>
    )
  }

  return (
    <main>
      <h1>Find your table</h1>
      {checkError && <p>Couldn&apos;t reach the server, try again.</p>}
      <input value={query} onChange={(e) => handleQueryChange(e.target.value)} placeholder="Type your name" />
      <ul>
        {matches.map((m) => (
          <li key={m.id}>
            <button onClick={() => pickMatch(m)}>{m.name} — {m.tableLabel ?? 'unassigned'}</button>
          </li>
        ))}
      </ul>
      {searchError && <p>Couldn&apos;t reach the server, try again.</p>}
      {!searchError && query.trim().length >= 2 && matches.length === 0 && <p>No match, try again.</p>}
    </main>
  )
}
