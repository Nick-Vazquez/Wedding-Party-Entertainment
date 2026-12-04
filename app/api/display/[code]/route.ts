import { loadDisplaySnapshot } from '@/lib/db/displaySnapshot'

export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const snapshot = await loadDisplaySnapshot(code)
  if (!snapshot) return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  return Response.json(snapshot, { headers: { 'Cache-Control': 'no-store' } })
}
