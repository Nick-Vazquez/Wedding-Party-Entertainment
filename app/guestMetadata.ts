import type { Metadata } from 'next'
import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { cardHash, cardVariant, previewDescription, toCardFields } from '@/lib/domain/linkPreview'
import { currentPhase } from '@/lib/guestPhase'
import { CARD_SIZE } from '@/lib/og/cardSize'
import { getSiteOrigin } from '@/lib/siteOrigin'

export const noindexMetadata: Metadata = { robots: { index: false } }

// Link-preview metadata for the URLs that get texted to guests.
export async function eventLinkMetadata(
  joinCode: string,
  { namesOnly = false }: { namesOnly?: boolean } = {}
): Promise<Metadata> {
  const event = await getEventByJoinCode(joinCode)

  const title = event?.name ?? 'Event'
  // null, not undefined: otherwise the root layout's app description is inherited.
  const variant = !event
    ? null
    : namesOnly
      ? 'names'
      : cardVariant(currentPhase(event).phase, event.branding.keepRecapPrivate)
  const description = event && variant !== 'names' ? previewDescription(event) : null
  const forced = namesOnly ? '&card=names' : ''
  const query = event && variant ? `?v=${cardHash(toCardFields(event, variant))}${forced}` : ''
  const image = {
    url: `/api/og/${encodeURIComponent(event?.joinCode ?? joinCode.toUpperCase())}${query}`,
    ...CARD_SIZE,
    alt: title,
  }

  return {
    ...noindexMetadata,
    metadataBase: getSiteOrigin(),
    title,
    description,
    openGraph: { type: 'website', title, description: description ?? undefined, images: [image] },
    twitter: { card: 'summary_large_image', title, description: description ?? undefined, images: [image] },
  }
}
