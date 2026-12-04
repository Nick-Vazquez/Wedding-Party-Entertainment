'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/browserClient'
import { Card } from '@/components/ui/card'
import { useDeviceState } from '@/components/useDeviceState'
import { useAssignedSeat } from '@/components/useAssignedSeat'
import { effectiveTable, isTriviaLive } from '@/lib/domain/seating'

type Table = { id: string; label: string }
type Props = { eventId: string; eventCode: string; playHref: string; tables: Table[] }

function useTriviaLive(eventId: string) {
  const [live, setLive] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    async function refetch() {
      const { data, error } = await supabase
        .from('sessions')
        .select('status')
        .eq('event_id', eventId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (!error) setLive(isTriviaLive(data?.status))
    }

    // The session row may not exist yet, hence '*' filtered by event.
    const channel = supabase
      .channel(`event-trivia-${eventId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sessions', filter: `event_id=eq.${eventId}` }, refetch)
      // Fetching on subscribe also covers changes missed before (re)connecting.
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') refetch()
      })
    refetch()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [eventId])

  return live
}

// Mounted only once trivia is live, so the seat is read at that moment.
function SeatHint({ eventCode, playHref, tables, guestId, manualTableId }: {
  eventCode: string
  playHref: string
  tables: Table[]
  guestId: string
  manualTableId: string | null
}) {
  const seatTableId = useAssignedSeat(eventCode, guestId)
  if (!seatTableId) return null
  const table = effectiveTable(tables, manualTableId, seatTableId)
  if (!table) return null

  return (
    <Card className="p-0">
      <Link href={playHref} className="block p-3 font-medium">
        Trivia&apos;s starting: you&apos;re on {table.label} → Play
      </Link>
    </Card>
  )
}

export default function TriviaHint({ eventId, eventCode, playHref, tables }: Props) {
  const live = useTriviaLive(eventId)
  const { state } = useDeviceState(eventId, eventCode)
  if (!live || !state?.guestId) return null
  return (
    <SeatHint
      eventCode={eventCode}
      playHref={playHref}
      tables={tables}
      guestId={state.guestId}
      manualTableId={state.tableId}
    />
  )
}
