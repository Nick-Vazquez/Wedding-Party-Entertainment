'use client'

import { useEffect, useRef, useState } from 'react'

type Match = { id: string; name: string; tableId: string | null; tableLabel: string | null; similarity: number }
type Result = { guestName: string; tableLabel: string | null; floorplanUrl: string | null }
type CachedGuest = { guestId: string; guestName: string }

// Scoped per event, same reasoning as PlayClient's tableStorageKey: a device
// that found its table at a previous event must not silently reuse that
// match here.
function guestStorageKey(eventCode: string) {
  return `guestId:${eventCode}`
}

export default function FindClient({ eventCode }: { eventCode: string }) {
  const [cached, setCached] = useState<CachedGuest | null>(() => {
    if (typeof window === 'undefined') return null
    const raw = window.localStorage.getItem(guestStorageKey(eventCode))
    return raw ? (JSON.parse(raw) as CachedGuest) : null
  })
  const [result, setResult] = useState<Result | null>(null)
  const [staleChecked, setStaleChecked] = useState(false)
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<Match[]>([])
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!cached) { setStaleChecked(true); return }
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
      .finally(() => setStaleChecked(true))
  }, [cached, eventCode])

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (query.trim().length < 2) { setMatches([]); return }
    debounceRef.current = setTimeout(() => {
      fetch(`/api/guests/search?eventCode=${encodeURIComponent(eventCode)}&q=${encodeURIComponent(query)}`)
        .then((response) => response.json())
        .then((data) => setMatches(data.matches ?? []))
    }, 250)
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [query, eventCode])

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
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Type your name" />
      <ul>
        {matches.map((m) => (
          <li key={m.id}>
            <button onClick={() => pickMatch(m)}>{m.name} — {m.tableLabel ?? 'unassigned'}</button>
          </li>
        ))}
      </ul>
      {query.trim().length >= 2 && matches.length === 0 && <p>No match, try again.</p>}
    </main>
  )
}
