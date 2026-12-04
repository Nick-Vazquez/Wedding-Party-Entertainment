'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/browserClient'
import { coalesce } from '@/lib/coalesce'
import type { TableAnswer } from '@/lib/domain/tableAnswers'

// Every table's current answer, for the DJ view and the display. Refetched rather
// than patched, so the majority rule runs in one place.
export function useTableAnswers(sessionId: string): TableAnswer[] {
  const [answers, setAnswers] = useState<TableAnswer[]>([])

  useEffect(() => {
    let cancelled = false
    const refetch = coalesce(async () => {
      const response = await fetch(`/api/sessions/${sessionId}/answers`)
      if (!response.ok) return
      const data = await response.json()
      if (!cancelled) setAnswers(data.answers)
    })
    refetch()

    const supabase = createClient()
    const channel = supabase
      .channel(`answer-votes-${sessionId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'answer_votes', filter: `session_id=eq.${sessionId}` }, refetch)
      // Also catches up on votes cast before the subscription (re)connected.
      .subscribe((state) => {
        if (state === 'SUBSCRIBED') refetch()
      })

    return () => {
      cancelled = true
      supabase.removeChannel(channel)
    }
  }, [sessionId])

  return answers
}
