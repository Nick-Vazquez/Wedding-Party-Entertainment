import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import FindClient from './FindClient'

export default async function FindPage({ params }: { params: Promise<{ eventCode: string }> }) {
  const { eventCode } = await params
  const event = await getEventByJoinCode(eventCode)

  if (!event) {
    return <main><p>Event not found. Check the link and try again.</p></main>
  }

  return <FindClient eventCode={eventCode} />
}
