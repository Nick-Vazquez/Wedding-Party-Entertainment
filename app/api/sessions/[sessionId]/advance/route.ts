import { SessionActionError, stepSessionInDb } from '@/lib/db/sessions'
import { isUuid } from '@/lib/domain/uuid'

// The primary step (D1): start, reveal, next or finish. Takes no body: the server
// decides which from the session's current state in the database.
export async function POST(_request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params
  if (!isUuid(sessionId)) return Response.json({ ok: false, error: 'invalid request' }, { status: 400 })
  try {
    const session = await stepSessionInDb(sessionId)
    return Response.json({ ok: true, session })
  } catch (error) {
    // I5: surface failures (e.g. a zero-row update under RLS) instead of always 200.
    const status = error instanceof SessionActionError ? error.status : 500
    return Response.json({ ok: false, error: error instanceof Error ? error.message : 'Unknown error' }, { status })
  }
}
