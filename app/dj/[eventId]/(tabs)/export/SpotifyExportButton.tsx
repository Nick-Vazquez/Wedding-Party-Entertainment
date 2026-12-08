'use client'

import * as React from 'react'
import { Button, buttonVariants } from '@/components/ui/button'
import type { PlaylistResult } from '@/lib/domain/playlistExporter'
import { exportToSpotify } from './exportActions'

export type SpotifyExportState = 'empty' | 'connect' | 'reconnect' | 'ready'

const RECONNECT = 'Reconnect Spotify to export playlists.'

function ConnectLink({ label }: { label: string }) {
  const className = buttonVariants({ variant: 'outline', className: 'h-auto min-h-8 self-start whitespace-normal' })
  return (
    // eslint-disable-next-line @next/next/no-html-link-for-pages -- a Link prefetch could run this GET handler and overwrite the OAuth state cookie
    <a href="/dj/spotify/connect" className={className}>
      {label}
    </a>
  )
}

function Result({ result }: { result: PlaylistResult }) {
  if (result.status === 'reconnect') return <ConnectLink label={RECONNECT} />
  if (result.status === 'failed') {
    return (
      <p role="alert" className="text-sm text-destructive">
        Couldn&apos;t create the playlist. An incomplete playlist may have been left in Spotify, so check there before
        trying again.
      </p>
    )
  }
  return (
    <div role="status" className="flex flex-col gap-2 text-sm">
      {result.url ? (
        <p>
          Playlist created with {result.exported} {result.exported === 1 ? 'song' : 'songs'}.{' '}
          <a href={result.url} target="_blank" rel="noreferrer" className="underline">
            Open playlist
          </a>
        </p>
      ) : (
        <p>Nothing could be exported: no song is linked to a Spotify track.</p>
      )}
      {result.skipped.length > 0 && (
        <div>
          <p className="text-muted-foreground">Skipped (not linked to a Spotify track):</p>
          <ul aria-label="Skipped songs" className="list-disc pl-5">
            {result.skipped.map((song, i) => (
              <li key={i} className="break-words">
                {song.title} — {song.artist}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

export function SpotifyExportButton({ eventId, state }: { eventId: string; state: SpotifyExportState }) {
  const [busy, setBusy] = React.useState(false)
  const [result, setResult] = React.useState<PlaylistResult | null>(null)

  if (state === 'empty') {
    return (
      <Button type="button" variant="outline" className="self-start" disabled>
        Nothing to export
      </Button>
    )
  }
  if (state === 'connect') return <ConnectLink label="Connect Spotify" />
  if (state === 'reconnect') return <ConnectLink label={RECONNECT} />

  async function create() {
    setBusy(true)
    setResult(null)
    try {
      setResult(await exportToSpotify(eventId))
    } catch {
      setResult({ status: 'failed' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {/* Disabled while running: a second click would create a second playlist. */}
      <Button type="button" variant="outline" className="self-start" disabled={busy} onClick={() => void create()}>
        Create Spotify playlist
      </Button>
      {result && <Result result={result} />}
    </div>
  )
}
