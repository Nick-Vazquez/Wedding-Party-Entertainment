import { getValidAccessToken } from '@/lib/db/djSpotifyTokens'
import { pushToQueue } from '@/lib/spotify/queue'
import { acceptRequest } from '@/lib/db/songRequests'

export async function POST(request: Request, { params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params
  const { djUserId, spotifyTrackId } = await request.json()

  const token = await getValidAccessToken(djUserId)
  if (!token) return Response.json({ error: 'RECONNECT_SPOTIFY' }, { status: 409 })

  try {
    await pushToQueue(token, spotifyTrackId)
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('NO_ACTIVE_DEVICE')) {
      return Response.json({ error: 'NO_ACTIVE_DEVICE' }, { status: 409 })
    }
    throw err
  }

  await acceptRequest(requestId)
  return Response.json({ ok: true })
}
