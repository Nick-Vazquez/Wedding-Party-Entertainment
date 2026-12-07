import { z } from 'zod'
import { authorizeDjEvent, isUuid } from '@/lib/auth/djEventApi'
import { removeEventSong, updateEventSongNote } from '@/lib/db/eventSongs'

const patchSchema = z.object({ note: z.string().trim().max(500).nullable() })

type Ctx = { params: Promise<{ eventId: string; songId: string }> }

async function authorizeSong(ctx: Ctx) {
  const { eventId, songId } = await ctx.params
  const auth = await authorizeDjEvent(eventId)
  if ('response' in auth) return { response: auth.response } as const
  if (!isUuid(songId)) return { response: Response.json({ error: 'NOT_FOUND' }, { status: 404 }) } as const
  // Scope by event as well as ownership: the song must belong to this event.
  const { data, error } = await auth.supabase
    .from('event_songs')
    .select('id')
    .eq('id', songId)
    .eq('event_id', eventId)
    .maybeSingle()
  if (error) throw error
  if (!data) return { response: Response.json({ error: 'NOT_FOUND' }, { status: 404 }) } as const
  return { supabase: auth.supabase, songId, eventId } as const
}

export async function PATCH(request: Request, ctx: Ctx) {
  const auth = await authorizeSong(ctx)
  if ('response' in auth) return auth.response
  const body = patchSchema.safeParse(await request.json().catch(() => null))
  if (!body.success) return Response.json({ error: 'INVALID_BODY' }, { status: 400 })
  await updateEventSongNote(auth.supabase, auth.eventId, auth.songId, body.data.note || null)
  return Response.json({ ok: true })
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const auth = await authorizeSong(ctx)
  if ('response' in auth) return auth.response
  await removeEventSong(auth.supabase, auth.eventId, auth.songId)
  return Response.json({ ok: true })
}
