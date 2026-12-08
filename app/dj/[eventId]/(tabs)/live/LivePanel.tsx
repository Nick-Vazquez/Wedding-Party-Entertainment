'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/browserClient'
import { loadRankedRequests } from '@/lib/db/rankedRequests'
import { coalesce } from '@/lib/coalesce'
import { useSpotifyQueuePoll } from '@/components/useSpotifyQueuePoll'
import { RequestList } from '@/components/RequestList'
import { RowAlert } from '@/components/RowAlert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ClearableInput } from '@/components/patterns/ClearableInput'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { MAX_ANNOUNCEMENT_LENGTH, type DisplayCommand, type PickableScene } from '@/lib/domain/display'
import type { Track } from '@/lib/domain/musicCatalog'
import type { DisplayState } from '@/lib/db/displayState'
import type { RankedRequest } from '@/components/RequestRow'

const SCENES: [PickableScene | null, string][] = [
  ['welcome', 'Welcome'],
  ['now_playing', 'Now playing'],
  ['standings', 'Standings'],
  [null, 'Rotate'],
]

export default function LivePanel({
  eventId,
  djUserId,
  joinCode,
  initialState,
  initialRequests,
  spotifyConnected,
}: {
  eventId: string
  djUserId: string
  joinCode: string
  initialState: DisplayState
  initialRequests: RankedRequest[]
  spotifyConnected: boolean
}) {
  const [state, setState] = useState(initialState)
  const [requests, setRequests] = useState(initialRequests)
  const [announcement, setAnnouncement] = useState('')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Track[]>([])
  const [error, setError] = useState<string | null>(null)
  const needsReconnect = useSpotifyQueuePoll(eventId, djUserId, state.source === 'spotify')
  const playing = (state.nowPlaying as { track?: Track } | null)?.track

  useEffect(() => {
    const supabase = createClient()
    const refetch = coalesce(async () => {
      setRequests((await loadRankedRequests(supabase, eventId, ['pending', 'accepted'])).requests)
    })
    const channel = supabase
      .channel(`live-${eventId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'song_requests', filter: `event_id=eq.${eventId}` }, refetch)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'request_votes' }, refetch)
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [eventId])

  async function send(command: DisplayCommand): Promise<boolean> {
    setError(null)
    const response = await fetch(`/api/dj/${eventId}/display`, {
      method: 'PATCH',
      body: JSON.stringify(command),
    }).catch(() => null)
    if (!response?.ok) {
      setError('Could not update the display. Try again.')
      return false
    }
    setState((await response.json()).state)
    return true
  }

  async function announce(event: React.FormEvent) {
    event.preventDefault()
    if (announcement.trim() && (await send({ type: 'announce', text: announcement }))) setAnnouncement('')
  }

  async function search(event: React.FormEvent) {
    event.preventDefault()
    const response = await fetch(`/api/music/search?q=${encodeURIComponent(query)}`).catch(() => null)
    if (!response?.ok) return setError('Search failed. Try again.')
    setError(null)
    setResults((await response.json()).tracks)
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-4">
      <a href={`/display/${joinCode}`} target="_blank" rel="noopener noreferrer" className="text-sm hover:underline">
        Open the big screen
      </a>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Scene</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            {SCENES.map(([scene, label]) => (
              <Button
                key={label}
                variant={state.scene === scene ? 'default' : 'outline'}
                aria-pressed={state.scene === scene}
                onClick={() => send({ type: 'scene', scene })}
              >
                {label}
              </Button>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">Trivia takes over by itself while a session runs.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Announcement</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <form onSubmit={announce} className="flex gap-2">
            <Input
              aria-label="Announcement"
              value={announcement}
              onChange={(e) => setAnnouncement(e.target.value)}
              maxLength={MAX_ANNOUNCEMENT_LENGTH}
              placeholder="One line of text"
            />
            <Button type="submit">Announce</Button>
          </form>
          <Button variant="outline" onClick={() => send({ type: 'clear_announcement' })}>
            Clear announcement
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Now playing</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2">
            {(['manual', 'spotify'] as const).map((source) => (
              <Button
                key={source}
                variant={state.source === source ? 'default' : 'outline'}
                aria-pressed={state.source === source}
                disabled={source === 'spotify' && !spotifyConnected}
                onClick={() => send({ type: 'source', source })}
              >
                {source === 'manual' ? 'Manual' : 'Spotify'}
              </Button>
            ))}
          </div>
          {!spotifyConnected && (
            // A route handler that redirects to Spotify, so not a <Link>.
            // eslint-disable-next-line @next/next/no-html-link-for-pages
            <a href="/dj/spotify/connect" className="text-sm text-muted-foreground hover:underline">
              Connect Spotify
            </a>
          )}

          {state.source === 'spotify' ? (
            <>
              <p className="text-sm">Following your Spotify queue. Keep this page open.</p>
              {needsReconnect && <RowAlert kind="RECONNECT_SPOTIFY" />}
            </>
          ) : (
            <>
              <p className="text-sm">{playing ? `${playing.title} — ${playing.artist}` : 'Nothing set.'}</p>
              {playing && (
                <Button variant="outline" onClick={() => send({ type: 'clear_track' })}>
                  Clear track
                </Button>
              )}
              <form onSubmit={search} className="flex gap-2">
                <ClearableInput
                  aria-label="Search for a track"
                  value={query}
                  onValueChange={setQuery}
                  clearLabel="Clear track search"
                  onClear={() => setResults([])}
                  placeholder="Search for a track"
                  containerClassName="flex-1"
                />
                <Button type="submit">Search</Button>
              </form>
              {results.map((track) => (
                <Button
                  key={track.providerTrackId}
                  variant="outline"
                  className="h-auto justify-start text-left whitespace-normal"
                  onClick={async () => {
                    if (await send({ type: 'play_track', track })) setResults([])
                  }}
                >
                  {track.title} — {track.artist}
                </Button>
              ))}
              <h3 className="text-sm font-semibold">Requests</h3>
              <RequestList
                requests={requests}
                showRequesters
                showPreEventTags
                emptyMessage="No queued requests."
                renderActions={(r) => (
                  <Button onClick={() => send({ type: 'play_request', requestId: r.id })}>Play</Button>
                )}
              />
            </>
          )}
        </CardContent>
      </Card>
    </main>
  )
}
