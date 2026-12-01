import { getValidAccessToken } from '@/lib/db/djSpotifyTokens'
import { readQueue } from '@/lib/spotify/queue'
import { saveSnapshot } from '@/lib/db/spotifyQueueSnapshot'
import { markPlayedIfNowPlaying } from '@/lib/db/songRequests'

export async function POST(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const { djUserId } = await request.json()
  const token = await getValidAccessToken(djUserId)
  if (!token) return Response.json({ error: 'RECONNECT_SPOTIFY' }, { status: 409 })

  try {
    const snapshot = await readQueue(token)
    await saveSnapshot(eventId, snapshot)
    if (snapshot.nowPlaying) await markPlayedIfNowPlaying(eventId, snapshot.nowPlaying.id)
    return Response.json({ ok: true })
  } catch (err) {
    console.error('Queue snapshot poll failed', err)
    return Response.json({ error: 'POLL_FAILED' }, { status: 500 })
  }
}
