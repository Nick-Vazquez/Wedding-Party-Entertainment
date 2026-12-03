import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'

// This route reads uncached, request-scoped data (getEventByJoinCode() calls
// cookies() via the Supabase server client) on every request, so it cannot be
// prerendered under cacheComponents. `instant = false` opts it into Next's
// "blocking route" rendering mode instead of requiring a Suspense boundary.
export const instant = false

export default async function EventHubPage({ params }: { params: Promise<{ sessionCode: string }> }) {
  const { sessionCode } = await params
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
