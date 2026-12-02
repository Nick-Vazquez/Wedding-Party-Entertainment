import Link from 'next/link'
import { Alert, AlertDescription } from '@/components/ui/alert'

export type RowAlertKind = 'NO_ACTIVE_DEVICE' | 'RECONNECT_SPOTIFY' | 'ERROR'

export function RowAlert({ kind }: { kind: RowAlertKind }) {
  return (
    <Alert variant="destructive">
      <AlertDescription>
        {kind === 'NO_ACTIVE_DEVICE' && 'Start playback on a device first'}
        {kind === 'RECONNECT_SPOTIFY' && <Link href="/dj/spotify/connect">Reconnect Spotify</Link>}
        {kind === 'ERROR' && 'Could not update this request. Try again.'}
      </AlertDescription>
    </Alert>
  )
}
