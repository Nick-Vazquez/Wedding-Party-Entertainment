import { createClient } from '@/lib/supabase/serverClient'
import { getEventById } from '@/lib/db/events'
import { checkJoinCode } from '@/lib/db/joinCodes'

// Inline availability for the settings field.
export async function GET(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return Response.json({ error: 'UNAUTHENTICATED' }, { status: 401 })

  const event = await getEventById(eventId)
  if (!event || event.djUserId !== userData.user.id) {
    return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  }

  const code = new URL(request.url).searchParams.get('code') ?? ''
  return Response.json(await checkJoinCode(event, code), { headers: { 'Cache-Control': 'no-store' } })
}
