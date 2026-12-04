import { connection } from 'next/server'
import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { cardHash, cardVariant, formatEventDate, formatEventTime, toCardFields } from '@/lib/domain/linkPreview'
import { currentPhase } from '@/lib/guestPhase'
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
  const { searchParams } = new URL(request.url)
  const version = searchParams.get('v')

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

    const fields = toCardFields(
      event,
      // The private recap URL asks for the names card in every phase.
      searchParams.get('card') === 'names'
        ? 'names'
        : cardVariant(currentPhase(event).phase, event.branding.keepRecapPrivate)
    )
    const date = formatEventDate(fields.startsAt, fields.timezone)
    const time = formatEventTime(fields.startsAt, fields.timezone)
    const detail =
      fields.variant === 'recap' ? [date, 'Recap'].filter(Boolean).join(' · ') : date && `${date} · ${time}`
    const body = await renderCard({
      title: fields.name,
      detail,
      logo,
      footer: fields.djName && `Music by ${fields.djName}`,
    })

    return png(body, failed ? FALLBACK : version === cardHash(fields) ? IMMUTABLE : STALE)
  } catch (error) {
    console.error('og: card failed', error)
    return genericCard()
  }
}
