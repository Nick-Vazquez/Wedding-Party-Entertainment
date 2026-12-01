import { listAnswersForSession } from '@/lib/db/answers'

export async function GET(_request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params
  const answers = await listAnswersForSession(sessionId)
  return Response.json({ answers })
}
