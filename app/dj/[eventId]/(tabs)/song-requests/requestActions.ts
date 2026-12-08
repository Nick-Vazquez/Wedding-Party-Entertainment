'use server'

import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { isUuid } from '@/lib/auth/djEventApi'
import { getValidAccessToken } from '@/lib/db/djSpotifyTokens'
import { acceptRequest, findDjPendingRequest, rejectRequest } from '@/lib/db/songRequests'
import { pushToQueue } from '@/lib/spotify/queue'
import type { RowAlertKind } from '@/components/RowAlert'

export type RequestActionResult = { ok: true } | { ok: false; error: RowAlertKind }

const failed = (error: RowAlertKind): RequestActionResult => ({ ok: false, error })

// Server actions are public endpoints: re-check ownership on every call, and read
// the track id from the DB rather than trusting the client.
async function authorize(eventId: string, requestId: string) {
  if (!isUuid(eventId) || !isUuid(requestId)) return null
  const { userId } = await requireDjOwnedEvent(eventId)
  const request = await findDjPendingRequest(requestId, eventId, userId)
  return request && { userId, ...request }
}

// No revalidation: the queue is client state kept live over Realtime, so a
// route re-render would only cost a round trip.
export async function acceptSongRequest(eventId: string, requestId: string): Promise<RequestActionResult> {
  const request = await authorize(eventId, requestId)
  if (!request) return failed('ERROR')

  const token = await getValidAccessToken(request.userId)
  if (!token) return failed('RECONNECT_SPOTIFY')

  try {
    await pushToQueue(token, request.spotifyTrackId)
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('NO_ACTIVE_DEVICE')) return failed('NO_ACTIVE_DEVICE')
    throw err
  }

  return (await acceptRequest(requestId)) ? { ok: true } : failed('ERROR')
}

export async function rejectSongRequest(eventId: string, requestId: string): Promise<RequestActionResult> {
  if (!(await authorize(eventId, requestId))) return failed('ERROR')
  return (await rejectRequest(requestId)) ? { ok: true } : failed('ERROR')
}
