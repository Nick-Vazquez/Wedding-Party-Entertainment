import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { searchGuests } from '@/lib/db/guests'
import { buildSearchParams } from '@/lib/domain/fuzzySearch'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const eventCode = url.searchParams.get('eventCode') ?? ''
  const q = url.searchParams.get('q') ?? ''

  const event = await getEventByJoinCode(eventCode)
  if (!event) return Response.json({ error: 'event not found' }, { status: 404 })

  const params = buildSearchParams(event.id, q)
  if (!params) return Response.json({ matches: [] })

  const matches = await searchGuests(params)
  return Response.json({ matches })
}
