import { z } from 'zod'
import { authorizeDjEvent } from '@/lib/auth/djEventApi'
import { addEventSong, listEventSongs } from '@/lib/db/eventSongs'
import { findDuplicate } from '@/lib/domain/songMatch'
import { songRefSchema } from '@/lib/domain/songRef'

const bodySchema = z.object({
  list: z.enum(['must_play', 'do_not_play']),
  song: songRefSchema,
  note: z.string().trim().min(1).max(500).nullable().optional(),
})

export async function POST(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const auth = await authorizeDjEvent(eventId)
  if ('response' in auth) return auth.response

  const body = bodySchema.safeParse(await request.json().catch(() => null))
  if (!body.success) return Response.json({ error: 'INVALID_BODY' }, { status: 400 })
  const { list, song, note } = body.data

  const current = await listEventSongs(auth.supabase, eventId, list)
  if (findDuplicate(current.map((s) => s.song), song)) {
    return Response.json({ error: 'DUPLICATE' }, { status: 409 })
  }

  const result = await addEventSong(auth.supabase, eventId, list, song, note ?? null, 'dj')
  if ('error' in result) return Response.json({ error: 'DUPLICATE' }, { status: 409 })
  return Response.json({ id: result.id })
}
