'use client'

import * as React from 'react'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { RowEditor, RowEditorLayout } from '@/components/patterns/RowEditor'
import { useUrlSelection } from '@/components/patterns/useUrlSelection'
import { formatAutosaveStatus } from '@/lib/domain/autosaveStatus'
import type { Planning } from '@/lib/domain/planning'
import { findConflicts, type Conflict, type RunOfShowItem } from '@/lib/domain/runOfShow'
import { INSERTABLE_MOMENTS } from '@/lib/domain/runOfShowTemplates'
import { PlanningHeaderForm, type PlanningEdit } from './PlanningHeaderForm'
import { useChangesRail } from './ChangesPanel'
import { ITEM_PARAM } from './rowParams'
import { RunOfShowItemEditor, type ItemPatch } from './RunOfShowItemEditor'
import { RunOfShowRow } from './RunOfShowRow'

export type TemplateOption = { id: string; name: string } // id 'standard' for the built-in

type Props = {
  eventId: string
  initialItems: RunOfShowItem[]
  initialPlanning: Planning
  templates: TemplateOption[]
  startMinutes: number | null
}

type Result = { ok: boolean; status: number; data: Record<string, unknown> | null }

async function send(method: string, url: string, body?: unknown): Promise<Result> {
  try {
    const res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { ok: res.ok, status: res.status, data: await res.json().catch(() => null) }
  } catch {
    return { ok: false, status: 0, data: null }
  }
}

const DUPLICATE_FIELDS = [
  'title',
  'plannedMinutes',
  'durationMinutes',
  'pinned',
  'song',
  'songNote',
  'people',
  'script',
  'cue',
  'vendors',
  'vendorNotes',
  'djNotes',
] as const

export function RunOfShowSection({ eventId, initialItems, initialPlanning, templates, startMinutes }: Props) {
  const [items, setItems] = React.useState(initialItems)
  const [planning, setPlanning] = React.useState(initialPlanning)
  const [clamped, setClamped] = React.useState<Set<string>>(new Set())
  // S7: the open item is URL state (?item=), replaced, never pushed.
  const [itemParam, setItemParam] = useUrlSelection(ITEM_PARAM)
  const rail = useChangesRail()
  const [blank, setBlank] = React.useState(false)
  const [panel, setPanel] = React.useState<'moment' | 'template' | 'save' | null>(null)
  const [confirmTemplate, setConfirmTemplate] = React.useState<string | null>(null)
  const [templateName, setTemplateName] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)
  const [notice, setNotice] = React.useState<string | null>(null)
  const [inFlight, setInFlight] = React.useState(0)
  const [lastSavedAt, setLastSavedAt] = React.useState<Date | null>(null)
  const [now, setNow] = React.useState(() => new Date())

  React.useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 5000)
    return () => clearInterval(t)
  }, [])

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const base = `/api/dj/${eventId}`

  async function tracked(method: string, url: string, body?: unknown): Promise<Result> {
    setInFlight((n) => n + 1)
    const result = await send(method, url, body)
    setInFlight((n) => n - 1)
    if (result.ok) {
      setLastSavedAt(new Date())
      setNow(new Date())
    }
    return result
  }

  const sorted = React.useMemo(() => [...items].sort((a, b) => a.position - b.position), [items])
  const ids = sorted.map((i) => i.id)

  // The editor autosaves on blur. Blurring first means switching rows or closing commits
  // the field being typed in, even when the close comes from Escape or a swipe.
  function commitFocused() {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  }
  function openItem(id: string | null) {
    commitFocused()
    setItemParam(id)
  }

  const conflictsById = React.useMemo(() => {
    const map = new Map<string, Conflict['kind'][]>()
    const add = (id: string, kind: Conflict['kind']) => map.set(id, [...(map.get(id) ?? []), kind])
    for (const c of findConflicts(items, planning.hardStop)) add(c.itemId, c.kind)
    for (const id of clamped) add(id, 'out_of_range')
    return map
  }, [items, planning.hardStop, clamped])

  // Writes are serialized per key so a slower earlier response can't land after a newer one.
  const queues = React.useRef(new Map<string, Promise<unknown>>())
  const latest = React.useRef(new Map<string, number>())
  function enqueue<T>(key: string, fn: (isNewest: () => boolean) => Promise<T>): Promise<T> {
    const n = (latest.current.get(key) ?? 0) + 1
    latest.current.set(key, n)
    const run = (queues.current.get(key) ?? Promise.resolve()).then(() => fn(() => latest.current.get(key) === n))
    queues.current.set(key, run.catch(() => undefined))
    return run
  }

  async function patchItem(id: string, patch: ItemPatch): Promise<boolean> {
    setError(null)
    const before = items.find((i) => i.id === id)
    // Optimistic, so the next edit builds on this one.
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)))
    if ('plannedMinutes' in patch) {
      setClamped((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
    }
    return enqueue(`item:${id}`, async (isNewest) => {
      const res = await tracked('PATCH', `${base}/run-of-show/${id}`, patch)
      if (!res.ok) {
        setError('Could not save the change.')
        if (before) {
          const revert = Object.fromEntries(Object.keys(patch).map((k) => [k, before[k as keyof RunOfShowItem]]))
          setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...revert } : i)))
        }
        return false
      }
      if (isNewest()) {
        // Merge only what this patch wrote (plus updatedAt): the response may predate a concurrent reorder or insert.
        const server = res.data!.item as RunOfShowItem
        const merged = Object.fromEntries(Object.keys(patch).map((k) => [k, server[k as keyof RunOfShowItem]]))
        setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...merged, updatedAt: server.updatedAt } : i)))
      }
      return true
    })
  }

  async function shiftAfter(itemId: string, deltaMinutes: number) {
    const res = await tracked('POST', `${base}/run-of-show/shift`, { itemId, deltaMinutes })
    if (!res.ok) return setError('Could not shift the following items.')
    const changes = res.data!.changes as { id: string; plannedMinutes: number; clamped: boolean }[]
    const byId = new Map(changes.map((c) => [c.id, c]))
    setItems((prev) => prev.map((i) => (byId.has(i.id) ? { ...i, plannedMinutes: byId.get(i.id)!.plannedMinutes } : i)))
    setClamped((prev) => {
      const next = new Set(prev)
      for (const c of changes) {
        if (c.clamped) next.add(c.id)
        else next.delete(c.id)
      }
      return next
    })
  }

  async function createItem(body: Record<string, unknown>): Promise<RunOfShowItem | null> {
    setError(null)
    let res = await tracked('POST', `${base}/run-of-show`, body)
    if (res.status === 409 && res.data?.error === 'CONFLICT_RETRY') {
      res = await tracked('POST', `${base}/run-of-show`, body)
    }
    if (!res.ok) {
      setError(
        res.data?.error === 'MOMENT_EXISTS'
          ? 'That moment is already in the run of show.'
          : 'Could not add the item. Try again.'
      )
      return null
    }
    const item = res.data!.item as RunOfShowItem
    setItems((prev) => [...prev.map((i) => (i.position >= item.position ? { ...i, position: i.position + 1 } : i)), item])
    return item
  }

  async function addMoment(moment: (typeof INSERTABLE_MOMENTS)[number] | null, afterPosition?: number) {
    setPanel(null)
    const item = await createItem({
      ...(afterPosition !== undefined && { afterPosition }),
      ...(moment
        ? {
            title: moment.title,
            momentKey: moment.momentKey,
            durationMinutes: moment.durationMinutes,
            pinned: moment.pinned,
            vendors: moment.vendors,
          }
        : { title: 'New moment' }),
    })
    if (item) openItem(item.id)
  }

  async function duplicate(source: RunOfShowItem) {
    const body: Record<string, unknown> = { afterPosition: source.position }
    for (const f of DUPLICATE_FIELDS) body[f] = source[f]
    const item = await createItem(body)
    if (item) openItem(item.id)
  }

  async function remove(id: string) {
    setError(null)
    const res = await tracked('DELETE', `${base}/run-of-show/${id}`)
    if (!res.ok) return setError('Could not delete the item.')
    setItems((prev) => prev.filter((i) => i.id !== id))
    if (new URLSearchParams(window.location.search).get(ITEM_PARAM) === id) setItemParam(null)
  }

  async function applyTemplate(template: string, replace: boolean) {
    setError(null)
    setNotice(null)
    setPanel(null)
    const res = await tracked('PUT', `${base}/run-of-show`, replace ? { template, replace: true } : { template })
    if (res.status === 409 && res.data?.error === 'HAS_ITEMS') return setConfirmTemplate(template)
    if (!res.ok) return setError('Could not apply the template.')
    setConfirmTemplate(null)
    setItems(res.data!.items as RunOfShowItem[])
    setClamped(new Set())
    setItemParam(null)
  }

  async function saveAsTemplate() {
    const name = templateName.trim()
    if (!name) return
    setError(null)
    const res = await tracked('POST', `${base}/run-of-show/template`, { name })
    if (!res.ok) return setError('Could not save the template.')
    setPanel(null)
    setTemplateName('')
    setNotice(`Saved template "${name}".`)
  }

  const planningRef = React.useRef(initialPlanning)

  async function savePlanning(edit: PlanningEdit): Promise<boolean> {
    setError(null)
    // Local state is built from the latest local values; the request carries only the edited top-level key
    // (couple is sent whole, from the latest local couple), so other fields can't be clobbered.
    const cur = planningRef.current
    const couple = {
      people: edit.couplePeople ?? cur.couple.people,
      introduction: edit.introduction ?? cur.couple.introduction,
    }
    const next: Planning = {
      venueAndContacts: edit.venueAndContacts ?? cur.venueAndContacts,
      hardStop: edit.hardStop !== undefined ? edit.hardStop : cur.hardStop,
      couple,
    }
    const patch: Partial<Planning> =
      edit.venueAndContacts !== undefined
        ? { venueAndContacts: edit.venueAndContacts }
        : edit.hardStop !== undefined
          ? { hardStop: edit.hardStop }
          : { couple }
    planningRef.current = next
    setPlanning(next)
    return enqueue('planning', async () => {
      const res = await tracked('PATCH', `${base}/planning`, patch)
      if (!res.ok) setError('Could not save the event details.')
      return res.ok
    })
  }

  async function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return
    const from = ids.indexOf(String(active.id))
    const to = ids.indexOf(String(over.id))
    if (from === -1 || to === -1) return

    const previous = items
    const orderedIds = arrayMove(ids, from, to)
    setError(null)
    setItems((prev) => prev.map((i) => ({ ...i, position: orderedIds.indexOf(i.id) })))
    const res = await tracked('PATCH', `${base}/run-of-show/reorder`, { ids: orderedIds })
    if (!res.ok) {
      setItems(previous)
      setError('Could not save the new order.')
    }
  }

  const presentKeys = new Set(items.flatMap((i) => (i.momentKey ? [i.momentKey] : [])))
  const availableMoments = INSERTABLE_MOMENTS.filter((m) => !(m.momentKey && presentKeys.has(m.momentKey)))
  const showEmpty = items.length === 0 && !blank
  const status = formatAutosaveStatus({ isSaving: inFlight > 0, isDirty: false, lastSavedAt, now })

  function templateButtons() {
    return (
      <div className="flex flex-wrap gap-2">
        {templates.map((t) => (
          <Button key={t.id} type="button" variant="outline" size="sm" onClick={() => void applyTemplate(t.id, false)}>
            {t.name}
          </Button>
        ))}
      </div>
    )
  }

  const selected = itemParam ? sorted.find((i) => i.id === itemParam) : undefined
  // Keep the last item's content while the sheet or panel animates closed (D-23).
  const [shownId, setShownId] = React.useState<string | null>(selected?.id ?? null)
  if (selected && selected.id !== shownId) setShownId(selected.id)
  const shownIndex = sorted.findIndex((i) => i.id === shownId)
  const shown = shownIndex === -1 ? undefined : sorted[shownIndex]
  const shownAfter = shown
    ? (sorted
        .slice(0, shownIndex)
        .reverse()
        .find((i) => i.plannedMinutes !== null)?.plannedMinutes ?? startMinutes)
    : null

  const editor = (
    <RowEditor
      open={selected !== undefined}
      onClose={() => openItem(null)}
      // Autosave: dirty means a write is still on its way (S7 beforeunload).
      dirty={inFlight > 0}
      title={shown?.title ?? ''}
    >
      {shown && (
        <RunOfShowItemEditor
          key={shown.id}
          item={shown}
          after={shownAfter}
          onPatch={(patch) => patchItem(shown.id, patch)}
          onShift={(delta) => shiftAfter(shown.id, delta)}
          moments={availableMoments}
          onAddBelow={(m) => void addMoment(m, shown.position)}
          onDuplicate={() => void duplicate(shown)}
          onDelete={() => void remove(shown.id)}
        />
      )}
    </RowEditor>
  )

  return (
    <RowEditorLayout editor={editor} editorOpen={selected !== undefined} aside={rail}>
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>Run of show</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <PlanningHeaderForm planning={planning} startMinutes={startMinutes} onSave={savePlanning} />

        <p className="min-h-5 text-xs text-muted-foreground" aria-live="polite">
          {status}
        </p>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}

        {confirmTemplate && (
          <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm">
            <span>Replace the current run of show?</span>
            <Button type="button" variant="destructive" size="sm" onClick={() => void applyTemplate(confirmTemplate, true)}>
              Replace
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setConfirmTemplate(null)}>
              Cancel
            </Button>
          </div>
        )}

        {showEmpty ? (
          <section aria-label="Start a run of show" className="flex flex-col gap-3">
            <h3 className="text-sm font-medium">Start from a template</h3>
            {templateButtons()}
            <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setBlank(true)}>
              Start blank
            </Button>
          </section>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setPanel(panel === 'moment' ? null : 'moment')}>
                Add moment
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setPanel(panel === 'template' ? null : 'template')}>
                Apply template
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={items.length === 0}
                onClick={() => setPanel(panel === 'save' ? null : 'save')}
              >
                Save as template
              </Button>
              {(['dj', 'vendor'] as const).map((view) => (
                <a
                  key={view}
                  href={`/dj/${eventId}/run-of-show/print?view=${view}`}
                  target="_blank"
                  rel="noopener"
                  className={buttonVariants({ variant: 'outline', size: 'sm' })}
                >
                  {view === 'dj' ? 'Print DJ sheet' : 'Print vendor sheet'}
                </a>
              ))}
            </div>
            {panel === 'moment' && (
              <ul aria-label="Moments" className="flex flex-wrap gap-2">
                {availableMoments.map((m) => (
                  <li key={m.momentKey}>
                    <Button type="button" variant="secondary" size="sm" onClick={() => void addMoment(m)}>
                      {m.title}
                    </Button>
                  </li>
                ))}
                <li>
                  <Button type="button" variant="secondary" size="sm" onClick={() => void addMoment(null)}>
                    Custom moment
                  </Button>
                </li>
              </ul>
            )}
            {panel === 'template' && templateButtons()}
            {panel === 'save' && (
              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  void saveAsTemplate()
                }}
              >
                <Input
                  value={templateName}
                  maxLength={80}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="Template name"
                  aria-label="Template name"
                  className="max-w-64"
                />
                <Button type="submit" size="sm" disabled={templateName.trim() === ''}>
                  Save template
                </Button>
              </form>
            )}

            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={ids} strategy={verticalListSortingStrategy}>
                <ul aria-label="Run of show items" className="flex flex-col gap-2">
                  {sorted.map((item) => (
                    <RunOfShowRow
                      key={item.id}
                      item={item}
                      conflicts={conflictsById.get(item.id) ?? []}
                      selected={selected?.id === item.id}
                      onOpen={() => openItem(item.id)}
                    />
                  ))}
                </ul>
              </SortableContext>
            </DndContext>
          </>
        )}
      </CardContent>
    </Card>
    </RowEditorLayout>
  )
}
