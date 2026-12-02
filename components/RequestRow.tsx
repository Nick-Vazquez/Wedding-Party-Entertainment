import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { RowAlert, type RowAlertKind } from '@/components/RowAlert'

export type RankedRequest = {
  id: string
  spotifyTrackId: string
  title: string
  artist: string
  albumArtUrl: string | null
  requestedAt: string
  voteCount: number
  rank: number
}

export function RequestRow({
  request,
  size = 'default',
  alert,
  actions,
}: {
  request: RankedRequest
  size?: 'default' | 'display'
  alert?: RowAlertKind | null
  actions?: React.ReactNode
}) {
  const isDisplay = size === 'display'

  return (
    <Card className={isDisplay ? 'p-4' : 'p-3'}>
      <div className="flex items-center gap-3">
        <Badge variant="secondary" className={isDisplay ? 'h-8 w-8 rounded-full text-base' : undefined}>
          {request.rank}
        </Badge>
        {request.albumArtUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={request.albumArtUrl}
            alt=""
            className={isDisplay ? 'size-16 rounded-md object-cover' : 'size-10 rounded-md object-cover'}
          />
        )}
        <div className="flex-1 overflow-hidden">
          <p className={isDisplay ? 'truncate text-xl font-medium' : 'truncate text-sm font-medium'}>
            {request.title} — {request.artist}
          </p>
          <p className={isDisplay ? 'text-base text-muted-foreground' : 'text-xs text-muted-foreground'}>
            {request.voteCount} votes
          </p>
        </div>
        {!isDisplay && actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
      {alert && (
        <div className="mt-2">
          <RowAlert kind={alert} />
        </div>
      )}
    </Card>
  )
}
