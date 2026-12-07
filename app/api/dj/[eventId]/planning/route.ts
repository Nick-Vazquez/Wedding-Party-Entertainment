import { authorizeDjEvent } from '@/lib/auth/djEventApi'
import { updatePlanning } from '@/lib/db/runOfShow'
import { parsePlanningPatch } from '@/lib/domain/runOfShowInput'

export async function PATCH(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const auth = await authorizeDjEvent(eventId)
  if ('response' in auth) return auth.response

  const parsed = parsePlanningPatch(await request.json().catch(() => null))
  if (!parsed.ok) return Response.json({ error: 'INVALID_BODY' }, { status: 400 })

  const planning = await updatePlanning(auth.supabase, eventId, parsed.patch)
  return Response.json({ planning })
}
