import { revealCurrentAnswer } from '@/lib/db/sessions'

export async function POST(_request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params
  try {
    await revealCurrentAnswer(sessionId)
    return Response.json({ ok: true })
  } catch (error) {
    // I5: surface failures instead of always returning 200.
    return Response.json({ ok: false, error: error instanceof Error ? error.message : 'Unknown error' }, { status: 500 })
  }
}
