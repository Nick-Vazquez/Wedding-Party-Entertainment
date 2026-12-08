import { authorizeDjEvent } from '@/lib/auth/djEventApi'
import { getEventById } from '@/lib/db/events'
import { loadSongExportInput } from '@/lib/db/songExport'
import { csvFileName, toCsv } from '@/lib/domain/csv'
import { buildSongExport } from '@/lib/domain/songExport'

export async function GET(_request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const auth = await authorizeDjEvent(eventId)
  if ('response' in auth) return auth.response

  const [event, input] = await Promise.all([getEventById(eventId), loadSongExportInput(auth.supabase, eventId)])
  const { ascii, utf8 } = csvFileName(event?.name ?? '')
  return new Response(toCsv(buildSongExport(input)), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${utf8}`,
      'Cache-Control': 'no-store',
    },
  })
}
