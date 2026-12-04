'use server'

// A server action rather than an API route: it is posted to the page's own URL,
// so on a private recap it receives the pass cookie scoped to /recap/<slug>.
import { cookies } from 'next/headers'
import { RECAP_PASS_COOKIE } from '@/app/recap/[slug]/passCookie'
import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { checkRecapPass, findRecapEvent } from '@/lib/db/recapAccess'
import { loadYourNightLines } from '@/lib/db/yourNight'
import { isUuid } from '@/lib/domain/uuid'
import type { NightLine } from '@/lib/domain/yourNight'
import { currentPhase } from '@/lib/guestPhase'

async function mayReadPrivateRecap(eventId: string, slug: unknown) {
  if (typeof slug !== 'string') return false
  const pass = (await cookies()).get(RECAP_PASS_COOKIE)?.value
  return !!pass && (await findRecapEvent(slug)) === eventId && (await checkRecapPass(slug, pass))
}

export async function loadYourNight(input: {
  joinCode: string
  recapSlug?: string
  guestId: string | null
  voterId: string | null
  tableId: string | null
}): Promise<NightLine[]> {
  // Arguments are client input: check shapes before they reach a query.
  const event = typeof input.joinCode === 'string' ? await getEventByJoinCode(input.joinCode) : null
  if (!event) return []
  const { phase } = currentPhase(event)
  if (phase === 'pre-event') return []
  if (phase === 'ended' && event.branding.keepRecapPrivate && !(await mayReadPrivateRecap(event.id, input.recapSlug))) {
    return []
  }

  const uuid = (value: unknown) => (isUuid(value) ? (value as string) : null)
  return loadYourNightLines(event, phase, {
    guestId: uuid(input.guestId),
    voterId: uuid(input.voterId),
    tableId: uuid(input.tableId),
  })
}
