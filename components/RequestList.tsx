import { RequestRow, type RankedRequest } from '@/components/RequestRow'
import type { RowAlertKind } from '@/components/RowAlert'

export function RequestList({
  requests,
  size = 'default',
  emptyMessage,
  renderActions,
  rowAlerts,
  showRequesters,
  showPreEventTags,
  doNotPlayFlags,
}: {
  requests: RankedRequest[]
  size?: 'default' | 'display'
  emptyMessage?: string
  renderActions?: (request: RankedRequest) => React.ReactNode
  rowAlerts?: Record<string, string>
  showRequesters?: boolean
  showPreEventTags?: boolean
  doNotPlayFlags?: Map<string, { note: string | null }>
}) {
  if (requests.length === 0) {
    return emptyMessage ? <p className="text-sm text-muted-foreground">{emptyMessage}</p> : null
  }

  return (
    <div className="flex flex-col gap-2">
      {requests.map((request) => (
        <RequestRow
          key={request.id}
          request={request}
          size={size}
          alert={rowAlerts?.[request.id] as RowAlertKind | undefined}
          actions={renderActions?.(request)}
          showRequester={showRequesters}
          showPreEventTag={showPreEventTags}
          doNotPlay={doNotPlayFlags?.get(request.id)}
        />
      ))}
    </div>
  )
}
