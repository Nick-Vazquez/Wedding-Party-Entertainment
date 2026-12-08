import { Alert, AlertDescription } from '@/components/ui/alert'

export type RowAlertKind = 'NO_ACTIVE_DEVICE' | 'RECONNECT_SPOTIFY' | 'ERROR'

export function RowAlert({ kind }: { kind: RowAlertKind }) {
  return (
    <Alert variant="destructive">
      <AlertDescription>
        {kind === 'NO_ACTIVE_DEVICE' && 'Start playback on a device first'}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a Link prefetch could run this GET handler and overwrite the OAuth state cookie */}
        {kind === 'RECONNECT_SPOTIFY' && <a href="/dj/spotify/connect">Reconnect Spotify</a>}
        {kind === 'ERROR' && 'Could not update this request. Try again.'}
      </AlertDescription>
    </Alert>
  )
}
