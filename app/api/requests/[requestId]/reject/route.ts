import { rejectRequest } from '@/lib/db/songRequests'

export async function POST(_request: Request, { params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params
  await rejectRequest(requestId)
  return Response.json({ ok: true })
}
