import { rejectRequest, requestBelongsToDj } from '@/lib/db/songRequests'
import { createClient } from '@/lib/supabase/serverClient'

export async function POST(_request: Request, { params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params

  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return Response.json({ error: 'UNAUTHENTICATED' }, { status: 401 })

  if (!(await requestBelongsToDj(requestId, userData.user.id))) {
    return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  }

  const updated = await rejectRequest(requestId)
  if (!updated) return Response.json({ error: 'NOT_UPDATED' }, { status: 409 })
  return Response.json({ ok: true })
}
