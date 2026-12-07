'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { Answer } from '@/lib/domain/questionnaire'
import type { ApplyResult } from '@/lib/db/questionnaireApply'

export type PanelChange = {
  questionId: string
  label: string
  before: Answer | undefined
  after: Answer | undefined
  descriptions: string[]
  placeable: boolean
}

function summarize(a: Answer | undefined): string {
  if (a === undefined) return 'Nothing'
  if (typeof a === 'string') return a === '' ? 'Nothing' : a
  const songText = (s: { title: string; artist: string }) => (s.artist ? `${s.title} - ${s.artist}` : s.title)
  if (Array.isArray(a)) {
    if (a.length === 0) return 'Nothing'
    return (a as unknown[])
      .map((x) => {
        if (typeof x === 'string') return x
        const o = x as { name?: string; title?: string; artist?: string }
        return o.name !== undefined ? o.name : songText({ title: o.title ?? '', artist: o.artist ?? '' })
      })
      .join(', ')
  }
  const parts = [a.song ? songText(a.song) : '', a.note].filter(Boolean)
  return parts.length ? parts.join(' - ') : 'Nothing'
}

export function ChangesPanel({ eventId, changes }: { eventId: string; changes: PanelChange[] }) {
  const router = useRouter()
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function apply(questionIds: string[] | 'all') {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/dj/${eventId}/questionnaire/apply`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ questionIds }),
      })
      const data: ApplyResult | null = await res.json().catch(() => null)
      if (!res.ok || !data) {
        setError('Could not apply. The changes may have moved; refreshing.')
      } else if (data.failed.length) {
        const names = data.failed.map((f) => changes.find((c) => c.questionId === f.questionId)?.label ?? f.questionId)
        setError(`Could not apply: ${names.join(', ')}`)
      }
      // The Planning sections remount on the new server state (B2-R3).
      router.refresh()
    } catch {
      setError('Could not apply. Check your connection.')
    } finally {
      setBusy(false)
    }
  }

  if (changes.length === 0) return null
  const placeable = changes.filter((c) => c.placeable)

  return (
    <Card role="region" aria-label="Changes from the couple">
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>Changes from the couple</CardTitle>
        {placeable.length > 1 && (
          <Button type="button" size="sm" disabled={busy} onClick={() => apply('all')}>
            Apply all
          </Button>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <ul className="flex flex-col gap-3">
          {changes.map((c) => (
            <li key={c.questionId} className="flex items-start justify-between gap-3 rounded border p-3">
              <div className="flex min-w-0 flex-col gap-1 text-sm">
                <span className="font-medium">{c.label}</span>
                <span className="text-muted-foreground">
                  {summarize(c.before)} {'->'} {summarize(c.after)}
                </span>
                {c.placeable ? (
                  c.descriptions.map((d) => <span key={d}>{d}</span>)
                ) : (
                  <span className="text-muted-foreground">
                    {c.descriptions.find((d) => d.startsWith("Can't place")) ?? "Can't place"}
                  </span>
                )}
              </div>
              {c.placeable && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  aria-label={`Apply ${c.label}`}
                  onClick={() => apply([c.questionId])}
                >
                  Apply
                </Button>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
