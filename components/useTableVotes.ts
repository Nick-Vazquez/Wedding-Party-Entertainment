'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/browserClient'
import { coalesce } from '@/lib/coalesce'
import type { Vote } from '@/lib/domain/tableAnswers'

async function postVote(vote: object) {
  const response = await fetch('/api/answers', { method: 'POST', body: JSON.stringify(vote) })
  if (!response.ok) throw new Error('request failed')
}

// This phone's view of one question: its table's votes and its own, plus casting.
export function useTableVotes({
  sessionId,
  questionId,
  tableId,
  voterId,
  status,
}: {
  sessionId: string
  questionId: string | null
  tableId: string | null // pass null until the effective table is settled
  voterId: string | null
  status: string
}) {
  const key = questionId && tableId && voterId ? `${questionId}:${tableId}` : null
  // Tagged with the question and table it was read for, so stale rows never show.
  const [loaded, setLoaded] = useState<{ key: string; votes: Vote[] } | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const refetchRef = useRef<() => void>(() => {})
  const votes = loaded && loaded.key === key ? loaded.votes : null
  const myVote = votes?.find((v) => v.voterId === voterId) ?? null

  useEffect(() => {
    if (!key) return
    let cancelled = false
    let known: Vote[] = []
    const query = new URLSearchParams({ questionId: questionId!, tableId: tableId!, voterId: voterId! })
    const refetch = coalesce(async () => {
      const response = await fetch(`/api/sessions/${sessionId}/votes?${query}`)
      if (!response.ok) return
      const data = await response.json()
      if (cancelled) return
      known = data.votes
      setLoaded({ key, votes: data.votes })
    })
    refetchRef.current = refetch
    refetch()

    const supabase = createClient()
    const channel = supabase
      .channel(`table-votes-${sessionId}-${key}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'answer_votes', filter: `session_id=eq.${sessionId}` }, (payload) => {
        const row = payload.new as { table_id?: string; voter_id?: string }
        // A voter who left this table shows up under their new one.
        if (row.table_id === tableId || known.some((v) => v.voterId === row.voter_id)) refetch()
      })
      .subscribe((state) => {
        if (state === 'SUBSCRIBED') refetch()
      })

    return () => {
      cancelled = true
      supabase.removeChannel(channel)
    }
  }, [sessionId, key, questionId, tableId, voterId])

  // Votes are frozen at reveal; read the final result even if an event was missed.
  useEffect(() => {
    if (status === 'revealed') refetchRef.current()
  }, [status])

  const cast = useCallback(
    (choiceIndex: number) => {
      if (!key) return
      postVote({ sessionId, questionId, tableId, voterId, choiceIndex }).then(
        () => {
          setFailed(null)
          refetchRef.current()
        },
        () => setFailed(key)
      )
    },
    [sessionId, key, questionId, tableId, voterId]
  )

  // The vote follows the guest to a new table, whether they tapped Change or
  // reloaded after a DJ reseat. Checked once per question and table, so a stale
  // second tab can't keep pulling the vote back.
  const checkedRef = useRef<string | null>(null)
  useEffect(() => {
    if (!votes || status !== 'running' || checkedRef.current === key) return
    checkedRef.current = key
    if (myVote && myVote.tableId !== tableId) cast(myVote.choiceIndex)
  }, [votes, status, key, myVote, tableId, cast])

  return { votes, myChoice: myVote?.choiceIndex ?? null, cast, submitError: key !== null && failed === key }
}
