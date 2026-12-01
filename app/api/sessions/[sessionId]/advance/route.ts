import { advanceSessionInDb } from '@/lib/db/sessions'

export async function POST(request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params
  const { eventId } = await request.json()
  await advanceSessionInDb(sessionId, eventId)
  return Response.json({ ok: true })
}
