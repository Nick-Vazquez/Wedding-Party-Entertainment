'use server'

import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { setLocked, setTokenHash } from '@/lib/db/questionnaires'
import { generatePlanToken } from '@/lib/domain/planToken'
import { isUuid } from '@/lib/auth/djEventApi'
import { getSiteOrigin } from '@/lib/siteOrigin'

// Server actions are public endpoints: re-check ownership on every call.
async function authed(eventId: string) {
  if (!isUuid(eventId)) throw new Error('Not found')
  return (await requireDjOwnedEvent(eventId)).supabase
}

// Returns the full URL exactly once; only its hash is stored. Never log the token or URL.
export async function createLink(eventId: string): Promise<{ url: string }> {
  const supabase = await authed(eventId)
  const { token, hash } = generatePlanToken()
  await setTokenHash(supabase, eventId, hash)
  return { url: `${getSiteOrigin().origin}/plan/${token}` }
}

export async function turnOffLink(eventId: string): Promise<void> {
  await setTokenHash(await authed(eventId), eventId, null)
}

export async function setLock(eventId: string, locked: boolean): Promise<void> {
  // Server actions take client-controlled values; don't trust the TypeScript signature.
  if (typeof locked !== 'boolean') throw new Error('Invalid input')
  await setLocked(await authed(eventId), eventId, locked)
}
