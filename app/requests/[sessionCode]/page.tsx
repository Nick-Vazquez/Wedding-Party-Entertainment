import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { listTablesForEvent } from '@/lib/db/tables'
import RequestsPlayClient from './RequestsPlayClient'

export default async function RequestsPlayPage({ params }: { params: Promise<{ sessionCode: string }> }) {
  const { sessionCode } = await params
  const event = await getEventByJoinCode(sessionCode)

  if (!event) {
    return <main><p>Session not found. Check the code and try again.</p></main>
  }

  const tables = await listTablesForEvent(event.id)

  return <RequestsPlayClient eventId={event.id} tables={tables} />
}
