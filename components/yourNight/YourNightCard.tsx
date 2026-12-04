'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { RecapSection } from '@/components/recap/RecapSections'
import { useDeviceState, useVoterId } from '@/components/useDeviceState'
import { coalesce } from '@/lib/coalesce'
import type { NightLine } from '@/lib/domain/yourNight'
import { createClient } from '@/lib/supabase/browserClient'
import { loadYourNight } from './actions'

// A reveal updates the session just before the question, so look once more.
const SETTLE_MS = 1500

// Renders whatever lines the sections return; it knows nothing about the apps.
export function YourNightCard({
  eventId,
  eventCode,
  joinCode,
  recapSlug,
}: {
  eventId: string
  eventCode: string // original join code, for device state
  joinCode: string
  recapSlug?: string // private recap only
}) {
  const { state } = useDeviceState(eventId, eventCode)
  const voterId = useVoterId(eventId, eventCode)
  const [lines, setLines] = useState<NightLine[]>([])
  const guestId = state?.guestId ?? null
  const tableId = state?.tableId ?? null

  useEffect(() => {
    if (!voterId) return // not hydrated yet
    let cancelled = false
    let settle: ReturnType<typeof setTimeout> | undefined
    const refetch = coalesce(async () => {
      const next = await loadYourNight({ joinCode, recapSlug, guestId, voterId, tableId })
      if (!cancelled) setLines(next)
    })

    const supabase = createClient()
    const byEvent = { schema: 'public', filter: `event_id=eq.${eventId}` }
    const channel = supabase
      .channel(`your-night-${eventId}-${Math.random()}`)
      .on('postgres_changes', { event: '*', table: 'song_requests', ...byEvent }, refetch)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'request_votes' }, refetch)
      .on('postgres_changes', { event: '*', table: 'sessions', ...byEvent }, () => {
        refetch()
        clearTimeout(settle)
        settle = setTimeout(refetch, SETTLE_MS)
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') refetch()
      })
    // Seating isn't broadcast; a DJ reseat shows when the phone is next looked at.
    const onVisible = () => {
      if (document.visibilityState === 'visible') refetch()
    }
    document.addEventListener('visibilitychange', onVisible)
    refetch()

    return () => {
      cancelled = true
      clearTimeout(settle)
      document.removeEventListener('visibilitychange', onVisible)
      supabase.removeChannel(channel)
    }
  }, [eventId, joinCode, recapSlug, guestId, voterId, tableId])

  if (lines.length === 0) return null
  return (
    <RecapSection title="Your night">
      <ul className="flex flex-col gap-2">
        {lines.map((line, index) => (
          <li key={index} className="flex items-center justify-between gap-3">
            <span className="min-w-0 break-words">{line.text}</span>
            {line.link && (
              <Link href={line.link.href} className="shrink-0 text-sm underline">
                {line.link.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </RecapSection>
  )
}
