'use client'

import * as React from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Button, buttonVariants } from '@/components/ui/button'
import { BoundedList } from '@/components/patterns/BoundedList'
import { RowEditor } from '@/components/patterns/RowEditor'
import { useHighlightControls } from '@/components/patterns/TargetHighlight'
import { useUrlSelection } from '@/components/patterns/useUrlSelection'
import { formatAnswer } from '@/lib/domain/answerFormat'
import { PLANNING_TABS, type ChangeTarget, type PlanningTab } from '@/lib/domain/planningTargets'
import type { Answer } from '@/lib/domain/questionnaire'
import type { ApplyResult, DismissResult } from '@/lib/db/questionnaireApply'
import { cn } from '@/lib/utils'
import { ITEM_PARAM, QUESTION_PARAM } from './rowParams'

export type PanelChange = {
  questionId: string
  label: string
  before: Answer | undefined
  after: Answer | undefined
  descriptions: string[]
  placeable: boolean
  unplaceableReason: string | null
  fingerprint: string
  target: ChangeTarget
}

type ChangesState = {
  eventId: string
  changes: PanelChange[]
  busy: boolean
  error: string | null
  apply: (targets: PanelChange[]) => Promise<void>
  dismiss: (targets: PanelChange[]) => Promise<void>
}

const ChangesContext = React.createContext<ChangesState | null>(null)

export function useChanges(): ChangesState {
  const ctx = React.useContext(ChangesContext)
  if (!ctx) throw new Error('useChanges needs a ChangesProvider')
  return ctx
}

export function usePlanningTab(): PlanningTab | null {
  const last = usePathname().split('/').at(-1)
  return PLANNING_TABS.find((t) => t.key === last)?.key ?? null
}

const tabLabel = (tab: PlanningTab) => PLANNING_TABS.find((t) => t.key === tab)!.label
const nothing = (a: Answer | undefined) => formatAnswer(a) || 'Nothing'
const plural = (n: number) => `${n} ${n === 1 ? 'change' : 'changes'}`

const post = (url: string, targets: PanelChange[]) =>
  fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ changes: targets.map((t) => ({ questionId: t.questionId, fingerprint: t.fingerprint })) }),
  })

// Owns apply and dismiss for every surface that lists the changes (wide rail, phone sheet).
export function ChangesProvider({
  eventId,
  changes,
  children,
}: {
  eventId: string
  changes: PanelChange[]
  children: React.ReactNode
}) {
  const router = useRouter()
  const { flash, hover } = useHighlightControls()
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const base = `/api/dj/${eventId}/questionnaire`

  const changedMessage = (n: number) =>
    `The couple changed ${n} ${n === 1 ? 'answer' : 'answers'} since you loaded this - review again.`

  const apply = React.useCallback(
    async (targets: PanelChange[]) => {
      setBusy(true)
      setError(null)
      hover(null)
      try {
        const res = await post(`${base}/apply`, targets)
        const data: ApplyResult | null = await res.json().catch(() => null)
        if (res.status === 500 && (data as { error?: string } | null)?.error === 'MARK_FAILED') {
          setError('Changes may have applied. Reload to check.')
        } else if (!res.ok || !data) {
          setError('Could not apply. The changes may have moved; refreshing.')
        } else {
          if (data.failed.length) {
            const names = data.failed.map((f) => changes.find((c) => c.questionId === f.questionId)?.label ?? f.questionId)
            setError(`Could not apply: ${names.join(', ')}`)
          } else if (data.changed.length) {
            setError(changedMessage(data.changed.length))
          }
          // "Show the effect where it lands": the rows these changes wrote to flash.
          flash(targets.filter((t) => data.applied.includes(t.questionId)).map((t) => t.target.key))
        }
        // The sub-tab remounts on the new server state (B2-R3); the layout drops applied changes.
        router.refresh()
      } catch {
        setError('Could not apply. Check your connection.')
      } finally {
        setBusy(false)
      }
    },
    [base, changes, flash, hover, router]
  )

  const dismiss = React.useCallback(
    async (targets: PanelChange[]) => {
      setBusy(true)
      setError(null)
      hover(null)
      try {
        const res = await post(`${base}/dismiss`, targets)
        const data: DismissResult | null = await res.json().catch(() => null)
        if (!res.ok || !data) setError('Could not dismiss. The changes may have moved; refreshing.')
        else if (data.changed.length) setError(changedMessage(data.changed.length))
        router.refresh()
      } catch {
        setError('Could not dismiss. Check your connection.')
      } finally {
        setBusy(false)
      }
    },
    [base, hover, router]
  )

  const value = React.useMemo(
    () => ({ eventId, changes, busy, error, apply, dismiss }),
    [eventId, changes, busy, error, apply, dismiss]
  )
  return <ChangesContext.Provider value={value}>{children}</ChangesContext.Provider>
}

function ChangeItem({
  change,
  currentTab,
  goToAlways,
  onNavigate,
}: {
  change: PanelChange
  currentTab: PlanningTab | null
  goToAlways: boolean
  onNavigate?: () => void
}) {
  const { eventId, busy, apply, dismiss } = useChanges()
  const { hover, flash } = useHighlightControls()
  const { tab, key } = change.target
  const elsewhere = tab !== currentTab

  const goTo = () => {
    onNavigate?.()
    flash([key])
  }

  return (
    <li
      className="flex flex-col gap-2 rounded-lg border p-3 text-sm"
      onMouseEnter={() => hover(key)}
      onMouseLeave={() => hover(null)}
      onFocus={() => hover(key, true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) hover(null)
      }}
    >
      <span className="font-medium">{change.label}</span>
      <span className="line-clamp-3 text-muted-foreground">
        {nothing(change.before)} {'->'} {nothing(change.after)}
      </span>
      {change.placeable ? (
        change.descriptions.map((d, i) => <span key={i}>{d}</span>)
      ) : (
        <span className="text-muted-foreground">{change.unplaceableReason ?? "Can't place"}</span>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {change.placeable && (
          <Button type="button" size="sm" disabled={busy} aria-label={`Apply ${change.label}`} onClick={() => apply([change])}>
            Apply
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          aria-label={`Dismiss ${change.label}`}
          onClick={() => dismiss([change])}
        >
          Dismiss
        </Button>
        {elsewhere ? (
          <Link
            href={`/dj/${eventId}/planning/${tab}`}
            onClick={goTo}
            className={cn(buttonVariants({ variant: 'link', size: 'sm' }), 'ml-auto px-0')}
          >
            Go to {tabLabel(tab)}
          </Link>
        ) : (
          goToAlways && (
            <Button type="button" variant="link" size="sm" className="ml-auto px-0" onClick={goTo}>
              Show
            </Button>
          )
        )}
      </div>
    </li>
  )
}

// The list itself, shared by the wide rail and the phone/desktop sheet.
function ChangesRegion({
  goToAlways = false,
  onNavigate,
  listClassName,
}: {
  goToAlways?: boolean
  onNavigate?: () => void
  listClassName?: string
}) {
  const { changes, busy, error, apply } = useChanges()
  const currentTab = usePlanningTab()
  const placeable = changes.filter((c) => c.placeable)

  return (
    <section role="region" aria-label="Changes from the couple" className="flex min-h-0 flex-col gap-3">
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <BoundedList
        aria-label="Pending changes"
        maxHeightClassName={listClassName}
        controls={
          placeable.length > 1 && (
            <Button type="button" size="sm" className="self-start" disabled={busy} onClick={() => apply(placeable)}>
              Apply all
            </Button>
          )
        }
      >
        <ul className="flex flex-col gap-2">
          {changes.map((c) => (
            <ChangeItem
              key={c.questionId}
              change={c}
              currentTab={currentTab}
              goToAlways={goToAlways}
              onNavigate={onNavigate}
            />
          ))}
        </ul>
      </BoundedList>
    </section>
  )
}

// Wide tier: the inbox rail, docked through RowEditorLayout's `aside`. Pass the result
// straight to `aside`; it's null when nothing is pending, so the rail disappears.
export function useChangesRail(): React.ReactNode {
  const { changes } = useChanges()
  if (changes.length === 0) return null
  return (
    <div className="flex min-h-0 flex-col gap-3 rounded-xl bg-card p-4 text-card-foreground ring-1 ring-foreground/10">
      <h2 className="text-base font-medium">Changes from the couple ({changes.length})</h2>
      <ChangesRegion listClassName="max-h-[calc(100dvh-10rem)]" />
    </div>
  )
}

// S11 below wide: a banner that opens the same list in a sheet (phone) or overlay panel (desktop).
export function ChangesBanner() {
  const { changes } = useChanges()
  const [open, setOpen] = React.useState(false)
  const [itemParam, setItemParam] = useUrlSelection(ITEM_PARAM)
  const [questionParam, setQuestionParam] = useUrlSelection(QUESTION_PARAM)
  const n = changes.length

  // S5: one right-edge surface at a time. A row opening while Review is open closes
  // Review. Only the moment a row opens counts: right after openReview clears the
  // params, a render can still see the old value, and that mustn't close Review again.
  const rowOpen = itemParam !== null || questionParam !== null
  const [rowWasOpen, setRowWasOpen] = React.useState(rowOpen)
  if (rowOpen !== rowWasOpen) {
    setRowWasOpen(rowOpen)
    if (rowOpen && open) setOpen(false)
  }

  // Everything handled: close, so the next batch doesn't reopen the sheet by itself.
  if (n === 0 && open) setOpen(false)
  if (n === 0) return null

  // Opening Review closes the row editor. Both Planning editors autosave on blur
  // (D-41), so blurring the focused field first commits it and nothing needs confirming.
  const openReview = () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    setItemParam(null)
    setQuestionParam(null)
    setOpen(true)
  }

  return (
    <>
      {/* Review sits beside the text, not at the far edge: at the desktop tier a row editor overlays the
          right edge, and Review must stay reachable to swap to it (S5). */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/40 px-3 py-2 text-sm xl:hidden">
        <span>{plural(n)} from the couple</span>
        <Button type="button" size="sm" variant="outline" onClick={openReview}>
          Review
        </Button>
      </div>
      <RowEditor open={open} onClose={() => setOpen(false)} title={`Changes from the couple (${n})`}>
        <ChangesRegion goToAlways onNavigate={() => setOpen(false)} listClassName="max-h-none" />
      </RowEditor>
    </>
  )
}
