'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/browserClient'
import { rankRequests } from '@/lib/domain/requestRanking'

type Table = { id: string; label: string }
type Track = { id: string; title: string; artist: string; albumArtUrl: string | null }
type Vote = { requestId: string; tableId: string }

type RankedRequest = {
  id: string
  spotifyTrackId: string
  title: string
  artist: string
  albumArtUrl: string | null
  requestedAt: string
  voteCount: number
  rank: number
}

// I8: scope the localStorage key per event so a device that requested songs at a
// previous event doesn't silently skip the table picker and attribute new requests
// to a table from a different event.
function tableStorageKey(eventId: string) {
  return `tableId:${eventId}`
}

export default function RequestsPlayClient({
  eventId,
  tables,
  initialRequests,
  initialVotes,
}: {
  eventId: string
  tables: Table[]
  initialRequests: RankedRequest[]
  initialVotes: Vote[]
}) {
  const [tableId, setTableId] = useState<string | null>(
    () => (typeof window !== 'undefined' ? window.localStorage.getItem(tableStorageKey(eventId)) : null)
  )
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Track[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState(false)
  const [submittedTrackId, setSubmittedTrackId] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState(false)
  const [requests, setRequests] = useState<RankedRequest[]>(initialRequests)
  const [votes, setVotes] = useState<Vote[]>(initialVotes)
  const [voteError, setVoteError] = useState(false)

  // Live ranked list: mirrors DisplayClient's refetch-and-rerank block so a guest's
  // phone updates as other tables request and vote.
  useEffect(() => {
    const supabase = createClient()

    async function refetch() {
      const { data: pending, error: pendingError } = await supabase
        .from('song_requests')
        .select('id, spotify_track_id, title, artist, album_art_url, requested_at')
        .eq('event_id', eventId)
        .eq('status', 'pending')
      if (pendingError) return

      const { data: voteRows, error: voteFetchError } = await supabase
        .from('request_votes')
        .select('request_id, table_id, song_requests!inner(event_id)')
        .eq('song_requests.event_id', eventId)
      if (voteFetchError) return

      const pendingRequests = pending.map((r) => ({
        id: r.id,
        spotifyTrackId: r.spotify_track_id,
        title: r.title,
        artist: r.artist,
        albumArtUrl: r.album_art_url,
        requestedAt: r.requested_at,
      }))
      const nextVotes: Vote[] = voteRows.map((v: any) => ({ requestId: v.request_id, tableId: v.table_id }))

      const ranked = rankRequests(pendingRequests, nextVotes)
      const rankedRequests = ranked
        .map((r) => {
          const request = pendingRequests.find((req) => req.id === r.requestId)
          if (!request) return null
          return { ...request, voteCount: r.voteCount, rank: r.rank }
        })
        .filter((r): r is RankedRequest => r !== null)
        .sort((a, b) => a.rank - b.rank)

      setRequests(rankedRequests)
      setVotes(nextVotes)
    }

    const channel = supabase
      .channel(`requests-guest-${eventId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'song_requests', filter: `event_id=eq.${eventId}` }, () => {
        refetch()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'request_votes' }, () => {
        refetch()
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [eventId])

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

  async function postRequest(track: Track) {
    const response = await fetch('/api/requests', {
      method: 'POST',
      body: JSON.stringify({ eventId, tableId, track }),
    })
    if (!response.ok) throw new Error('request failed')
  }

  async function requestTrack(track: Track) {
    if (!tableId) return
    setSubmitError(false)
    try {
      await postRequest(track)
      setSubmittedTrackId(track.id)
    } catch {
      setSubmitError(true)
    }
  }

  // Upvoting reuses POST /api/requests: the track is already pending for this
  // event, so the endpoint's dedupe-as-vote path records a vote for this table.
  async function upvote(request: RankedRequest) {
    if (!tableId) return
    setVoteError(false)
    try {
      await postRequest({
        id: request.spotifyTrackId,
        title: request.title,
        artist: request.artist,
        albumArtUrl: request.albumArtUrl,
      })
    } catch {
      setVoteError(true)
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

  const votedRequestIds = new Set(votes.filter((v) => v.tableId === tableId).map((v) => v.requestId))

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

      <h2>Up for request</h2>
      {requests.length === 0 ? (
        <p>No requests yet — be the first.</p>
      ) : (
        <ol>
          {requests.map((request) => {
            const alreadyVoted = votedRequestIds.has(request.id)
            return (
              <li key={request.id}>
                #{request.rank} {request.title} &mdash; {request.artist} ({request.voteCount} votes){' '}
                <button onClick={() => upvote(request)} disabled={alreadyVoted}>
                  {alreadyVoted ? 'Upvoted' : 'Upvote'}
                </button>
              </li>
            )
          })}
        </ol>
      )}
      {voteError && <p>Couldn&apos;t register your vote, try again.</p>}

      <p><button onClick={changeTable}>Change table</button></p>
    </main>
  )
}
