import { getEventById } from '@/lib/db/events'
import { buildQrSvg, buildQrPng } from '@/lib/domain/qrcode'
import { createClient } from '@/lib/supabase/serverClient'

export async function GET(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const format = new URL(request.url).searchParams.get('format') ?? 'svg'
  if (format !== 'svg' && format !== 'png') {
    return Response.json({ error: 'INVALID_FORMAT' }, { status: 400 })
  }

  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return Response.json({ error: 'UNAUTHENTICATED' }, { status: 401 })

  const event = await getEventById(eventId)
  if (!event || event.djUserId !== userData.user.id) {
    return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  }

  const origin = new URL(request.url).origin
  const targetUrl = `${origin}/event/${event.joinCode}`
  const logoUrl = event.qrLogoUrl ?? event.logoUrl ?? undefined

  if (format === 'svg') {
    const svg = await buildQrSvg(targetUrl, logoUrl)
    return new Response(svg, {
      headers: {
        'Content-Type': 'image/svg+xml',
        'Content-Disposition': 'attachment; filename="event-qr.svg"',
        'Cache-Control': 'no-store',
      },
    })
  }

  const png = await buildQrPng(targetUrl, logoUrl)
  return new Response(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png',
      'Content-Disposition': 'attachment; filename="event-qr.png"',
      'Cache-Control': 'no-store',
    },
  })
}
