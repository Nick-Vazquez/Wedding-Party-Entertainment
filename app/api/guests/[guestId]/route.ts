import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { getGuestByIdForEvent } from '@/lib/db/guests'
import { getTableById } from '@/lib/db/tables'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(request: Request, { params }: { params: Promise<{ guestId: string }> }) {
  const { guestId } = await params
  if (!UUID_RE.test(guestId)) return Response.json({ error: 'guest not found' }, { status: 404 })

  const url = new URL(request.url)
  const eventCode = url.searchParams.get('eventCode') ?? ''

  const event = await getEventByJoinCode(eventCode)
  if (!event) return Response.json({ error: 'event not found' }, { status: 404 })

  // Scope by event_id, not just guestId, so a cached guestId from one event
  // can't be replayed against a different event's code.
  const guest = await getGuestByIdForEvent(guestId, event.id)
  if (!guest) return Response.json({ error: 'guest not found' }, { status: 404 })

  const table = guest.tableId ? await getTableById(guest.tableId) : null

  return Response.json({
    guestName: guest.name,
    tableId: guest.tableId,
    tableLabel: table?.label ?? null,
    floorplanUrl: table?.floorplanUrl ?? null,
  })
}
