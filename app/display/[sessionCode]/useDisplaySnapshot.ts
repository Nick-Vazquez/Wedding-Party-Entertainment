'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/browserClient'
import { coalesce } from '@/lib/coalesce'
import type { DisplaySnapshot } from '@/lib/db/displaySnapshot'

// Backstop for missed events and for what Realtime doesn't cover (DJ profile, questions, tables).
const POLL_MS = 15_000
const TIMEOUT_MS = 10_000

const EVENT_TABLES = ['display_state', 'sessions', 'song_requests', 'spotify_queue_snapshot']

const offsetFrom = (serverNow: number) => serverNow - Date.now()

// Refetches the whole snapshot instead of patching it; a failure keeps the last good one.
export function useDisplaySnapshot(code: string, initial: DisplaySnapshot | null) {
  const [snapshot, setSnapshot] = useState(initial)
  // Server time minus this device's, so a wrong laptop clock can't mistime scenes.
  const [clockOffset, setClockOffset] = useState(0)
  const [now, setNow] = useState(initial?.serverNow ?? 0)

  const refetch = useMemo(
    () =>
      coalesce(async () => {
        const response = await fetch(`/api/display/${code}`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(TIMEOUT_MS),
        })
        if (!response.ok) return
        const next: DisplaySnapshot = await response.json()
        setSnapshot(next)
        const offset = offsetFrom(next.serverNow)
        // Ignore jitter, or a burst of refetches would keep restarting the ticker.
        setClockOffset((previous) => (Math.abs(offset - previous) > 1000 ? offset : previous))
      }),
    [code]
  )

  useEffect(() => {
    refetch()
    const poll = setInterval(refetch, POLL_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') refetch()
    }
    window.addEventListener('online', refetch)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(poll)
      window.removeEventListener('online', refetch)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refetch])

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now() + clockOffset), 500)
    return () => clearInterval(tick)
  }, [clockOffset])

  const eventId = snapshot?.event.id
  useEffect(() => {
    if (!eventId) return
    const supabase = createClient()
    const channel = supabase
      .channel(`display-${eventId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'events', filter: `id=eq.${eventId}` }, refetch)
    for (const table of EVENT_TABLES) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `event_id=eq.${eventId}` }, refetch)
    }
    // Database changes start flowing a little after SUBSCRIBED, so look again once they do.
    channel.on('system', {}, refetch)
    // Fires again after a reconnect, which catches up on anything missed.
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') refetch()
    })
    return () => {
      supabase.removeChannel(channel)
    }
  }, [eventId, refetch])

  const sessionId = snapshot?.session?.id
  useEffect(() => {
    if (!sessionId) return
    const supabase = createClient()
    const channel = supabase
      .channel(`display-votes-${sessionId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'answer_votes', filter: `session_id=eq.${sessionId}` }, refetch)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') refetch()
      })
    return () => {
      supabase.removeChannel(channel)
    }
  }, [sessionId, refetch])

  // The session turns 'revealed' just before the question is stamped, so look again.
  const awaitingAnswer = snapshot?.session?.status === 'revealed' && snapshot.question?.correctChoiceIndex === null
  useEffect(() => {
    if (!awaitingAnswer) return
    const retry = setInterval(refetch, 1000)
    return () => clearInterval(retry)
  }, [awaitingAnswer, refetch])

  return { snapshot, now }
}
