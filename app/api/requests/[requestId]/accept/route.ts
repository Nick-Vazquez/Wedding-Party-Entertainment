import { getValidAccessToken } from '@/lib/db/djSpotifyTokens'
import { pushToQueue } from '@/lib/spotify/queue'
import { acceptRequest, requestBelongsToDj } from '@/lib/db/songRequests'
import { createClient } from '@/lib/supabase/serverClient'

export async function POST(request: Request, { params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params
  const { spotifyTrackId } = await request.json()

  // Identity comes from the session, never the request body.
  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return Response.json({ error: 'UNAUTHENTICATED' }, { status: 401 })
  const djUserId = userData.user.id

  if (!(await requestBelongsToDj(requestId, djUserId))) {
    return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  }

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

  const updated = await acceptRequest(requestId)
  if (!updated) return Response.json({ error: 'NOT_UPDATED' }, { status: 409 })
  return Response.json({ ok: true })
}
