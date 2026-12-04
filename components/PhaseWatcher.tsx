'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/browserClient'

const MAX_TIMEOUT_MS = 2 ** 31 - 1

// Re-renders the server page when its phase or event settings may have changed.
// Client state survives a refresh.
export function PhaseWatcher({
  eventId,
  changesAt,
  now,
}: {
  eventId: string
  changesAt: number | null
  now: number
}) {
  const router = useRouter()

  // Delay measured on the server's clock, so a wrong phone clock doesn't matter.
  // `now` is a dependency: an early refresh re-arms the timer.
  useEffect(() => {
    if (changesAt === null) return
    const timer = setTimeout(() => router.refresh(), Math.min(changesAt - now, MAX_TIMEOUT_MS))
    return () => clearTimeout(timer)
  }, [changesAt, now, router])

  useEffect(() => {
    const supabase = createClient()
    // Unique topic: a remount must not reuse a channel that is still being removed.
    const channel = supabase
      .channel(`phase-${eventId}-${Math.random()}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'events', filter: `id=eq.${eventId}` }, () =>
        router.refresh()
      )
      // Refreshing on subscribe covers changes missed before (re)connecting.
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') router.refresh()
      })
    // Phones throttle timers and drop sockets in the background.
    const onVisible = () => {
      if (document.visibilityState === 'visible') router.refresh()
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      supabase.removeChannel(channel)
    }
  }, [eventId, router])

  return null
}
