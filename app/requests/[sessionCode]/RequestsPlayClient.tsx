'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/browserClient'
import { loadRankedRequests } from '@/lib/db/rankedRequests'
import RequesterName from './RequesterName'
import { RequestList } from '@/components/RequestList'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useDeviceState, useVoterId } from '@/components/useDeviceState'
import type { RankedRequest } from '@/components/RequestRow'
import type { Track } from '@/lib/domain/musicCatalog'
import type { Vote } from '@/lib/domain/requestRanking'
import { parseBranding } from '@/lib/domain/branding'

export default function RequestsPlayClient({
  eventId,
  eventCode,
  initialRequests,
  initialVotes,
  initialShowRequesterNames,
}: {
  eventId: string
  eventCode: string
  initialRequests: RankedRequest[]
  initialVotes: Vote[]
  initialShowRequesterNames: boolean
}) {
  const { state: device, update } = useDeviceState(eventId, eventCode)
  const voterId = useVoterId(eventId, eventCode)
  const [showRequesterNames, setShowRequesterNames] = useState(initialShowRequesterNames)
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
  // phone updates as other guests request and vote.
  useEffect(() => {
    const supabase = createClient()

    async function refetch() {
      // On a failed refetch keep what's on screen.
      const next = await loadRankedRequests(supabase, eventId).catch(() => null)
      if (!next) return
      setRequests(next.requests)
      setVotes(next.votes)
    }

    const channel = supabase
      .channel(`requests-guest-${eventId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'song_requests', filter: `event_id=eq.${eventId}` }, () => {
        refetch()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'request_votes' }, () => {
        refetch()
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'events', filter: `id=eq.${eventId}` }, (payload) => {
        setShowRequesterNames(parseBranding((payload.new as { branding: unknown }).branding).showRequesterNames)
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [eventId])

  async function search(e: React.FormEvent) {
    e.preventDefault()
    if (!query.trim()) return
    setSearching(true)
    setSearchError(false)
    try {
      const response = await fetch(`/api/music/search?q=${encodeURIComponent(query)}`)
      if (!response.ok) throw new Error('search failed')
      const data = await response.json()
      setResults(data.tracks)
    } catch {
      setSearchError(true)
    } finally {
      setSearching(false)
    }
  }

  async function post(url: string, body: object) {
    const response = await fetch(url, { method: 'POST', body: JSON.stringify(body) })
    if (!response.ok) throw new Error('request failed')
  }

  async function requestTrack(track: Track) {
    if (!voterId) return
    setSubmitError(false)
    const requester = device?.guestId
      ? { guestId: device.guestId }
      : device?.guestName
        ? { name: device.guestName }
        : undefined
    try {
      await post('/api/requests', { eventId, voterId, requester, track })
      setSubmittedTrackId(track.providerTrackId)
    } catch {
      setSubmitError(true)
    }
  }

  async function upvote(request: RankedRequest) {
    if (!voterId) return
    setVoteError(false)
    try {
      await post(`/api/requests/${request.id}/vote`, { voterId })
    } catch {
      setVoteError(true)
    }
  }

  const votedRequestIds = new Set(votes.filter((v) => v.voterId === voterId).map((v) => v.requestId))

  return (
    <main className="mx-auto flex max-w-lg flex-col gap-4 p-4">
      <h1 className="text-xl font-semibold">Request a song</h1>
      {device && <RequesterName eventCode={eventCode} name={device.guestName} onSave={update} />}
      <form onSubmit={search} className="flex gap-2">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search for a song..."
        />
        <Button type="submit" disabled={searching}>
          Search
        </Button>
      </form>
      {searchError && <p className="text-sm text-destructive">Couldn&apos;t search, try again.</p>}
      <div className="flex flex-col gap-2">
        {results.map((track) => (
          <Card key={track.providerTrackId} className="p-3">
            <div className="flex items-center gap-3">
              {track.albumArtUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={track.albumArtUrl} alt="" className="size-10 rounded-md object-cover" />
              )}
              <div className="flex-1 overflow-hidden">
                <p className="truncate text-sm font-medium">
                  {track.title} — {track.artist}
                </p>
              </div>
              <Button
                size="sm"
                variant={submittedTrackId === track.providerTrackId ? 'secondary' : 'default'}
                onClick={() => requestTrack(track)}
                disabled={!voterId}
              >
                {submittedTrackId === track.providerTrackId ? 'Requested!' : 'Request'}
              </Button>
            </div>
          </Card>
        ))}
      </div>
      {submitError && <p className="text-sm text-destructive">Couldn&apos;t submit your request, try again.</p>}

      <h2 className="text-lg font-semibold">Up for request</h2>
      <RequestList
        requests={requests}
        showRequesters={showRequesterNames}
        emptyMessage="No requests yet — be the first."
        renderActions={(request) => (
          <Button
            size="sm"
            variant={votedRequestIds.has(request.id) ? 'secondary' : 'default'}
            onClick={() => upvote(request)}
            disabled={!voterId || votedRequestIds.has(request.id)}
          >
            {votedRequestIds.has(request.id) ? 'Upvoted' : 'Upvote'}
          </Button>
        )}
      />
      {voteError && <p className="text-sm text-destructive">Couldn&apos;t register your vote, try again.</p>}
    </main>
  )
}
