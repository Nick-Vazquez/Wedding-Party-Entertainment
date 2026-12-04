import { createClient } from '@/lib/supabase/serverClient'
import { getEventById } from '@/lib/db/events'
import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { getDisplayState, saveDisplayState } from '@/lib/db/displayState'
import { markRequestPlayed } from '@/lib/db/songRequests'
import { hasSpotifyConnection } from '@/lib/db/djSpotifyTokens'
import { parseDisplayCommand } from '@/lib/domain/display'

export async function PATCH(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return Response.json({ error: 'UNAUTHENTICATED' }, { status: 401 })

  const event = await getEventById(eventId)
  if (!event || event.djUserId !== userData.user.id) {
    return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  }

  const command = parseDisplayCommand(await request.json().catch(() => null))
  if (!command) return Response.json({ error: 'INVALID_COMMAND' }, { status: 400 })

  switch (command.type) {
    case 'scene':
      await saveDisplayState(eventId, { scene: command.scene })
      break
    case 'announce': {
      const { announcementSeconds } = (await getEventByJoinCode(event.joinCode))!.branding
      await saveDisplayState(eventId, {
        announcement: command.text,
        announcement_until: new Date(Date.now() + announcementSeconds * 1000).toISOString(),
      })
      break
    }
    case 'clear_announcement':
      await saveDisplayState(eventId, { announcement: null, announcement_until: null })
      break
    case 'source':
      if (command.source === 'spotify' && !(await hasSpotifyConnection(userData.user.id))) {
        return Response.json({ error: 'RECONNECT_SPOTIFY' }, { status: 409 })
      }
      await saveDisplayState(eventId, { now_playing_source: command.source })
      break
    case 'play_request': {
      const played = await markRequestPlayed(command.requestId, eventId)
      if (!played) return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
      await saveDisplayState(eventId, { now_playing: played })
      break
    }
    case 'play_track':
      await saveDisplayState(eventId, { now_playing: { track: command.track, requesterName: null } })
      break
    case 'clear_track':
      await saveDisplayState(eventId, { now_playing: null })
      break
  }

  return Response.json({ state: await getDisplayState(eventId) })
}
