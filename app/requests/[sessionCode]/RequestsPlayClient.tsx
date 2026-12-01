'use client'

import { useState } from 'react'

type Table = { id: string; label: string }
type Track = { id: string; title: string; artist: string; albumArtUrl: string | null }

// I8: scope the localStorage key per event so a device that requested songs at a
// previous event doesn't silently skip the table picker and attribute new requests
// to a table from a different event.
function tableStorageKey(eventId: string) {
  return `tableId:${eventId}`
}

export default function RequestsPlayClient({ eventId, tables }: { eventId: string; tables: Table[] }) {
  const [tableId, setTableId] = useState<string | null>(
    () => (typeof window !== 'undefined' ? window.localStorage.getItem(tableStorageKey(eventId)) : null)
  )
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Track[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState(false)
  const [submittedTrackId, setSubmittedTrackId] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState(false)

  function joinTable(id: string) {
    window.localStorage.setItem(tableStorageKey(eventId), id)
    setTableId(id)
  }

  function changeTable() {
    window.localStorage.removeItem(tableStorageKey(eventId))
    setTableId(null)
  }

  async function search(e: React.FormEvent) {
    e.preventDefault()
    if (!query.trim()) return
    setSearching(true)
    setSearchError(false)
    try {
      const response = await fetch(`/api/spotify/search?q=${encodeURIComponent(query)}`)
      if (!response.ok) throw new Error('search failed')
      const data = await response.json()
      setResults(data.tracks)
    } catch {
      setSearchError(true)
    } finally {
      setSearching(false)
    }
  }

  async function requestTrack(track: Track) {
    if (!tableId) return
    setSubmitError(false)
    try {
      const response = await fetch('/api/requests', {
        method: 'POST',
        body: JSON.stringify({ eventId, tableId, track }),
      })
      if (!response.ok) throw new Error('request failed')
      setSubmittedTrackId(track.id)
    } catch {
      setSubmitError(true)
    }
  }

  if (!tableId) {
    return (
      <main>
        <h1>Pick your table</h1>
        <ul>
          {tables.map((t) => (
            <li key={t.id}><button onClick={() => joinTable(t.id)}>{t.label}</button></li>
          ))}
        </ul>
      </main>
    )
  }

  return (
    <main>
      <h1>Request a song</h1>
      <form onSubmit={search}>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search for a song..."
        />
        <button type="submit" disabled={searching}>Search</button>
      </form>
      {searchError && <p>Couldn&apos;t search, try again.</p>}
      <ul>
        {results.map((track) => (
          <li key={track.id}>
            {track.albumArtUrl && <img src={track.albumArtUrl} alt="" width={40} height={40} />}
            {track.title} &mdash; {track.artist}{' '}
            <button onClick={() => requestTrack(track)}>
              {submittedTrackId === track.id ? 'Requested!' : 'Request'}
            </button>
          </li>
        ))}
      </ul>
      {submitError && <p>Couldn&apos;t submit your request, try again.</p>}
      <p><button onClick={changeTable}>Change table</button></p>
    </main>
  )
}
