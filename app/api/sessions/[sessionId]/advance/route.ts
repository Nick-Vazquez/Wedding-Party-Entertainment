import { advanceSessionInDb } from '@/lib/db/sessions'

export async function POST(request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params
  const { eventId } = await request.json()
  try {
    await advanceSessionInDb(sessionId, eventId)
    return Response.json({ ok: true })
  } catch (error) {
    // I5: surface failures (e.g. an unauthenticated/unowned session update that RLS
    // silently matched zero rows for) instead of always returning 200.
    return Response.json({ ok: false, error: error instanceof Error ? error.message : 'Unknown error' }, { status: 500 })
  }
}
