import { connection } from 'next/server'
import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { cardHash, formatEventDate, formatEventTime, toCardFields } from '@/lib/domain/linkPreview'
import { blankCard, renderCard, type Card } from '@/lib/og/card'
import { loadCardLogo } from '@/lib/og/logo'

const GENERIC: Card = { title: "You're invited" }

// `v` matches the card's content, so that URL never needs refetching.
const IMMUTABLE = 'public, max-age=31536000, immutable'
// Missing or outdated `v`.
const STALE = 'public, max-age=300'
// Anything that failed or might start existing: retry soon.
const FALLBACK = 'public, max-age=60'

function png(body: ArrayBuffer | Uint8Array<ArrayBuffer>, cacheControl: string) {
  return new Response(body, { headers: { 'Content-Type': 'image/png', 'Cache-Control': cacheControl } })
}

async function genericCard() {
  try {
    return png(await renderCard(GENERIC), FALLBACK)
  } catch (error) {
    console.error('og: generic card render failed', error)
    return png(await blankCard(), 'no-store')
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  // Outside the try blocks: Next signals "not prerenderable" by throwing here.
  await connection()
  const { code } = await params
  const version = new URL(request.url).searchParams.get('v')

  try {
    const event = await getEventByJoinCode(code)
    if (!event) return genericCard()

    let failed = false
    const logo = event.logoUrl
      ? await loadCardLogo(event.logoUrl).catch((error) => {
          console.error('og: logo unavailable', error)
          failed = true
          return null
        })
      : null

    const date = formatEventDate(event.startsAt, event.timezone)
    const time = formatEventTime(event.startsAt, event.timezone)
    const fields = toCardFields(event)
    const body = await renderCard({
      title: fields.name,
      detail: date && `${date} · ${time}`,
      logo,
      footer: fields.djName && `Music by ${fields.djName}`,
    })

    return png(body, failed ? FALLBACK : version === cardHash(fields) ? IMMUTABLE : STALE)
  } catch (error) {
    console.error('og: card failed', error)
    return genericCard()
  }
}
