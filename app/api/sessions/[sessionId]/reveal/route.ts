import { revealCurrentAnswer } from '@/lib/db/sessions'

export async function POST(_request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params
  await revealCurrentAnswer(sessionId)
  return Response.json({ ok: true })
}
