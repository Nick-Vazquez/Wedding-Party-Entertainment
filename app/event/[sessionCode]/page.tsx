import { Suspense } from 'react'
import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'

async function EventHub({ sessionCode }: { sessionCode: string }) {
  const event = await getEventByJoinCode(sessionCode)

  if (!event) {
    return <main><p>Session not found. Check the code and try again.</p></main>
  }

  return (
    <main>
      <h1>Code {sessionCode.toUpperCase()}</h1>
      <ul>
        <li><a href={`/play/${sessionCode}`}>Play trivia</a></li>
        <li><a href={`/requests/${sessionCode}`}>Request a song</a></li>
        <li><a href={`/display/${sessionCode}`}>Live display</a></li>
      </ul>
    </main>
  )
}

export default async function EventHubPage({ params }: { params: Promise<{ sessionCode: string }> }) {
  const { sessionCode } = await params

  return (
    <Suspense fallback={<main><p>Loading...</p></main>}>
      <EventHub sessionCode={sessionCode} />
    </Suspense>
  )
}
