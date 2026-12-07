import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { RowAlert, type RowAlertKind } from '@/components/RowAlert'
import type { RankedRequest } from '@/lib/domain/requestRanking'

export type { RankedRequest }

export function RequestRow({
  request,
  size = 'default',
  alert,
  actions,
  showRequester = false,
  showPreEventTag = false,
  doNotPlay,
}: {
  request: RankedRequest
  size?: 'default' | 'display'
  alert?: RowAlertKind | null
  actions?: React.ReactNode
  showRequester?: boolean
  showPreEventTag?: boolean
  doNotPlay?: { note: string | null }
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
          {doNotPlay && (
            <p className="truncate text-xs">
              <Badge variant="destructive">Do not play</Badge>
              {doNotPlay.note && <span className="ml-2 text-muted-foreground">{doNotPlay.note}</span>}
            </p>
          )}
          {showRequester && request.requesterName && (
            <p className={isDisplay ? 'truncate text-base text-muted-foreground' : 'truncate text-xs text-muted-foreground'}>
              requested by {request.requesterName}
            </p>
          )}
        </div>
        {showPreEventTag && request.preEvent && <Badge variant="outline">pre-event</Badge>}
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
