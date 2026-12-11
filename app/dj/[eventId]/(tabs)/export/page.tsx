import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { getEventPhaseFields } from '@/lib/db/eventPhaseFields'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { buttonVariants } from '@/components/ui/button'
import { getGrantedScopes, hasSpotifyConnection } from '@/lib/db/djSpotifyTokens'
import { loadSongExportInput } from '@/lib/db/songExport'
import { hasPlaylistScope } from '@/lib/domain/playlistExporter'
import { buildSongExport, EXPORT_SECTIONS, playlistSongs } from '@/lib/domain/songExport'
import RecapCard from './RecapCard'
import { SpotifyExportButton, type SpotifyExportState } from './SpotifyExportButton'

export const instant = false

export default async function ExportPage({
  params,
}: {
  params: Promise<{ eventId: string }>
}) {
  const { eventId } = await params
  const { supabase, userId } = await requireDjOwnedEvent(eventId)

  const fields = await getEventPhaseFields(eventId)
  const [input, connected, scopes] = await Promise.all([
    loadSongExportInput(supabase, eventId),
    hasSpotifyConnection(userId),
    getGrantedScopes(userId),
  ])
  const rows = buildSongExport(input)
  let spotify: SpotifyExportState = 'ready'
  if (playlistSongs(rows).length === 0) spotify = 'empty'
  else if (!connected) spotify = 'connect'
  else if (!hasPlaylistScope(scopes)) spotify = 'reconnect'
  const outline = buttonVariants({ variant: 'outline' })

  return (
    <main className="flex max-w-3xl flex-col gap-4">
      <RecapCard eventId={eventId} keepPrivate={fields?.branding.keepRecapPrivate ?? false} />
      <Card>
        <CardHeader>
          <CardTitle>Export</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ul aria-label="Songs by section" className="flex max-w-xs flex-col text-sm">
            {EXPORT_SECTIONS.map(({ key, label }) => (
              <li key={key} className="flex justify-between gap-4 border-b py-1">
                <span>{label}</span>
                <span className="tabular-nums">{rows.filter((r) => r.section === key).length}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <a href={`/api/dj/${eventId}/export/songs.csv`} download className={outline}>
              Download CSV
            </a>
            <a href={`/dj/${eventId}/export/print`} target="_blank" rel="noopener" className={outline}>
              Printable list
            </a>
          </div>
          <div className="flex flex-col gap-2 border-t pt-4">
            <SpotifyExportButton eventId={eventId} state={spotify} />
            <p className="text-xs text-muted-foreground">
              Each connected DJ uses one of the app&apos;s 5 Spotify development seats.
            </p>
          </div>
        </CardContent>
      </Card>
    </main>
  )
}
